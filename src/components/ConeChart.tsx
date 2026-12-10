import { useLayoutEffect, useRef, useState } from 'react';
import { addDays, format, parseISO } from 'date-fns';
import { it, ptBR } from 'date-fns/locale';
import { chartGroups, periodKey, type Scope } from '../lib/coneChart';

const labels = {
  pt: { title: 'Gráfico dos cones', day: 'Dia', week: 'Semana', month: 'Mês', year: 'Ano', period: 'Período', days: 'Dias medidos', mean: 'Médias mensais', aerator: 'Aerador' },
  it: { title: 'Grafico dei coni', day: 'Giorno', week: 'Settimana', month: 'Mese', year: 'Anno', period: 'Periodo', days: 'Giorni misurati', mean: 'Medie mensili', aerator: 'Aeratore' },
};
const colors = ['#00796b', '#4169bf', '#b85b12'];

export default function ConeChart({ history, language, date }: {
  history: Parameters<typeof chartGroups>[0]; language: 'pt' | 'it'; date: string;
}) {
  const t = labels[language];
  const locale = language === 'it' ? it : ptBR;
  const [anchor, setAnchor] = useState(history.find(row => row.date === date)?.date ?? history[0].date);
  const [scope, setScope] = useState<Scope>(history.length > 1 ? 'month' : 'day');
  const scopes: Scope[] = ['day'];
  if (history.length > 1) scopes.push('week', 'month');
  if (history.some(row => row.date.slice(0, 7) !== history[0].date.slice(0, 7))) scopes.push('year');
  const annual = scope === 'year';
  const periods = new Map<string, string>();
  for (const row of history) {
    const key = periodKey(row.date, scope);
    if (!periods.has(key)) periods.set(key, row.date);
  }
  const periodLabel = (key: string) => {
    const start = parseISO(key);
    if (scope === 'week') return format(start, 'dd/MM/yyyy') + ' – ' + format(addDays(start, 6), 'dd/MM/yyyy');
    return format(start, annual ? 'yyyy' : scope === 'month' ? 'MMMM yyyy' : 'dd/MM/yyyy', { locale });
  };
  const groups = chartGroups(history, scope, anchor);
  const current = groups.find(group => anchor.startsWith(group.key))!;
  const selected = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const button = selected.current;
    const rail = button?.parentElement;
    if (rail && button) rail.scrollLeft = button.offsetLeft - (rail.clientWidth - button.offsetWidth) / 2;
  }, [scope, anchor]);
  const number = new Intl.NumberFormat(locale.code, { maximumFractionDigits: 1 });
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">{t.title}</h2>
      {scopes.length > 1 && <div className="flex rounded-xl bg-slate-100 p-1">
        {scopes.map(key => <button key={key} type="button" aria-pressed={scope === key} onClick={() => setScope(key)}
          className="flex-1 min-h-11 rounded-lg text-sm font-medium text-slate-600 aria-pressed:bg-teal-800 aria-pressed:text-white">{t[key]}</button>)}
      </div>}
      <select aria-label={t.period} value={periodKey(anchor, scope)} onChange={e => setAnchor(periods.get(e.target.value)!)}
        className="w-full rounded-xl border border-slate-200 bg-white px-3 min-h-12 capitalize">
        {[...periods.keys()].map(key => <option key={key} value={key}>{periodLabel(key)}</option>)}
      </select>
      <div className="rounded-2xl border border-slate-200 p-3 space-y-4">
        <div className="flex justify-between text-sm text-slate-600">
          <span>{annual ? t.mean : t.days + ' · ' + groups.length}</span><span>mL/L</span>
        </div>
        <div className="flex gap-2">
          <div className="h-48 flex flex-col justify-between text-right text-xs text-slate-500 tabular-nums">
            {[1000,750,500,250,0].map(n => <span className="leading-none h-0 -translate-y-1.5" key={n}>{n}</span>)}
          </div>
          <div className="relative flex flex-1 min-w-0 overflow-x-auto pb-2">
            {groups.map(group => <button type="button" key={group.key} aria-pressed={group === current}
              ref={group === current ? selected : undefined} onClick={() => setAnchor(group.date)}
              aria-label={group.key + ' · ' + group.values.map(v => number.format(v)).join(' / ') + ' mL/L'}
              className="min-w-11 flex-1 text-xs text-slate-500 aria-pressed:text-teal-800 aria-pressed:font-bold aria-pressed:bg-teal-50">
              <span className="relative flex justify-center items-end gap-0.5 h-48 border-b border-slate-300">
                {[0,25,50,75].map(y => <span key={y} className="absolute inset-x-0 border-t border-slate-200" style={{top:y+'%'}} />)}
                {group.values.map((v,i) => <span key={i} className="relative w-[23%] max-w-12 rounded-t-sm" style={{height:v/10+'%',backgroundColor:colors[i]}} />)}
              </span>
              <span className="block py-2">{format(parseISO(group.date), annual ? 'MMM' : 'dd/MM', { locale })}</span>
            </button>)}
          </div>
        </div>
        <div aria-live="polite">
          <p className="text-sm font-semibold capitalize mb-2">{format(parseISO(current.date), annual ? 'MMMM yyyy' : 'dd/MM/yyyy', {locale})}
            {annual && <span className="font-normal text-slate-500"> · {t.days} · {current.count}</span>}</p>
          <div className="grid grid-cols-3 gap-2">
            {current.values.map((v,i) => <div key={i} className="border-t-4 pt-2" style={{borderColor:colors[i]}}>
              <p className="text-xs text-slate-600">{t.aerator} {i+1}</p>
              <strong className="text-lg tabular-nums">{number.format(v)}</strong>
            </div>)}
          </div>
        </div>
      </div>
    </section>
  );
}
