import { useEffect, useState } from 'react';
import { CalendarDays, FileText, Search, Plus, BookOpen } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import ConeCalendar from './ConeCalendar';
import { formatAmount, parseAmount, prefix, readEntries, type Entry, type Unit } from '../lib/ledger';

const labels = {
  it: { title: 'Registro valori', name: 'Nome del registro', example: 'Es. Ore di lavoro', hours: 'Ore', money: 'Denaro', number: 'Quantità', unit: 'Unità', value: 'Valore', date: 'Data', save: 'Registra', saved: 'Valore registrato', notes: 'Note', calendar: 'Calendario', search: 'Cerca per periodo', from: 'Dal', to: 'Al', total: 'Totale', day: 'Totale del giorno', empty: 'Nessun valore registrato.', marker: 'Valori registrati', invalid: 'Controlla il valore inserito.', range: 'La data finale deve seguire quella iniziale.', error: 'Impossibile accedere ai dati sul dispositivo.', hint: '2,50 = 2 h 30 min · 2:50 = 2 h 50 min' },
  pt: { title: 'Registro de valores', name: 'Nome do registro', example: 'Ex. Horas de trabalho', hours: 'Horas', money: 'Dinheiro', number: 'Quantidade', unit: 'Unidade', value: 'Valor', date: 'Data', save: 'Registrar', saved: 'Valor registrado', notes: 'Notas', calendar: 'Calendário', search: 'Buscar por período', from: 'De', to: 'Até', total: 'Total', day: 'Total do dia', empty: 'Nenhum valor registrado.', marker: 'Valores registrados', invalid: 'Confira o valor informado.', range: 'A data final deve ser igual ou posterior à inicial.', error: 'Não foi possível acessar os dados no dispositivo.', hint: '2,50 = 2 h 30 min · 2:50 = 2 h 50 min' }
};
const field = 'mt-1.5 block min-h-11 w-full min-w-0 rounded-md border border-border bg-white px-3 text-base font-medium text-ink focus:border-emerald-700 focus:outline-2 focus:outline-emerald-700';
const label = 'block min-w-0 text-xs font-semibold text-slate-600';
export default function Ledger({ language, onClose }: { language: 'pt' | 'it'; onClose: () => void }) {
  const t = labels[language];
  const today = format(new Date(), 'yyyy-MM-dd');
  const [entries, setEntries] = useState<Entry[]>([]);
  const [name, setName] = useState('');
  const [unit, setUnit] = useState<Unit>('hours');
  const [value, setValue] = useState('');
  const [date, setDate] = useState(today);
  const [search, setSearch] = useState(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [message, setMessage] = useState('');
  useEffect(() => {
    function refresh(initial: boolean) {
      try {
        const saved = readEntries(localStorage);
        setEntries(saved);
        if (initial && saved.length) { setName(saved[0].name); setUnit(saved[0].unit); }
      } catch { setMessage(t.error); }
    }
    refresh(true);
    const update = (e: StorageEvent) => { if (!e.key || e.key.startsWith(prefix)) refresh(false); };
    window.addEventListener('storage', update);
    return () => window.removeEventListener('storage', update);
  }, [t]);
  const normalized = name.trim().toLowerCase();
  const series = entries.filter(e => e.unit === unit && e.name.toLowerCase() === normalized);
  const names = [...new Set(entries.map(e => e.name))];
  const invalidRange = !!(from && to && from > to);
  const rows = series.filter(e => search ? (!from || e.date >= from) && (!to || e.date <= to) : e.date === date)
    .sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created);
  const display = (amount: number) => formatAmount(amount, unit, language === 'it' ? 'it-IT' : 'pt-BR');
  const total = (list: Entry[]) => display(list.reduce((sum, entry) => sum + entry.amount, 0));
  function save(event: React.FormEvent) {
    event.preventDefault();
    const amount = parseAmount(value, unit);
    if (amount === null || !normalized) { setMessage(t.invalid); return; }
    try {
      const entry: Entry = { id: crypto.randomUUID(), created: Date.now(), date, name: series[0]?.name ?? name.trim(), unit, amount };
      localStorage.setItem(prefix + entry.id, JSON.stringify(entry));
      setEntries(readEntries(localStorage)); setName(entry.name); setValue(''); setSearch(false); setMessage(t.saved);
    } catch { setMessage(t.error); }
  }
  return <main className="app-shell app-scroll overflow-y-auto bg-bg text-ink">
    <div className="mx-auto max-w-5xl pb-[max(2rem,env(safe-area-inset-bottom))] md:px-8 md:pt-8">
      <form onSubmit={save} className="grid gap-4 border-t-4 border-t-emerald-700 border-b border-border bg-white px-4 pb-5 pt-4 sm:px-7 md:grid-cols-2 md:rounded-lg md:border md:border-t-4 md:shadow-sm">
        <div className="mb-1 flex items-center justify-between gap-2 border-b border-border pb-3 md:col-span-2"><h1 className="text-2xl font-black uppercase leading-tight tracking-tight md:text-3xl">{t.title}</h1>
          <button type="button" onClick={onClose} className="flex min-h-11 items-center gap-2 rounded-md border border-border bg-bg px-3 text-xs font-bold uppercase tracking-wide"><FileText size={17}/>{t.notes}</button></div>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 md:col-span-2">
          <label className={label}>{t.name}<input required maxLength={100} list="ledger-names" placeholder={t.example} className={field} value={name} onChange={e => {
            const next = e.target.value; setName(next);
            const previous = entries.find(item => item.name.toLowerCase() === next.trim().toLowerCase());
            if (previous) setUnit(previous.unit);
            setMessage('');
          }}/></label>
          <datalist id="ledger-names">{names.map(n => <option key={n} value={n}/>)}</datalist>
          <label className={label}>{t.unit}<select className={field} value={unit} onChange={e => { setUnit(e.target.value as Unit); setMessage(''); }}>
            {(['hours','money','number'] as const).map(u => <option key={u} value={u}>{t[u]}</option>)}</select></label>
        </div>
        <div><label className={label}>{t.value}<input required placeholder="0" className={field + ' font-bold tabular-nums'} value={value} inputMode={unit === 'hours' ? 'text' : 'decimal'} onChange={e => { setValue(e.target.value); setMessage(''); }}/></label>
        {unit === 'hours' && <p className="mt-1.5 text-xs text-slate-500">{t.hint}</p>}</div>
        <div className="[&>div>span]:text-xs [&>div>span]:font-semibold [&>div>span]:text-slate-600 [&>div>button]:mt-1.5 [&>div>button]:rounded-md"><ConeCalendar label={t.calendar} language={language} date={date} today={today} measured={new Set(series.map(e => e.date))}
          markerLabel={t.marker} onSelect={day => { setDate(day); setSearch(false); setMessage(''); }}/></div>
        <button className="flex min-h-12 items-center justify-center gap-2 rounded-md bg-emerald-800 px-4 text-xs font-black uppercase tracking-widest text-white hover:bg-emerald-900 md:col-span-2"><Plus size={17}/>{t.save}</button>
        {message && <p role="status" className="text-sm font-semibold md:col-span-2">{message}</p>}
      </form>
      <section className="space-y-4 px-4 pt-5 sm:px-7 md:px-0 md:pt-7">
        <div className="flex gap-5 border-b border-border">{[false,true].map(mode => <button key={String(mode)} type="button" aria-pressed={search === mode}
          className="flex min-h-11 items-center gap-2 border-b-2 border-transparent px-1 text-xs font-bold uppercase tracking-wide text-slate-500 aria-pressed:border-emerald-700 aria-pressed:text-emerald-800"
          onClick={() => setSearch(mode)}>{mode ? <Search size={16}/> : <CalendarDays size={16}/>}{mode ? t.search : language === 'it' ? 'Giorno' : 'Dia'}</button>)}</div>
        {search && <div className="grid grid-cols-2 gap-3"><label className={label}>{t.from}<input className={field} type="date" value={from} max={to || undefined} onChange={e => setFrom(e.target.value)}/></label>
          <label className={label}>{t.to}<input className={field} type="date" value={to} min={from || undefined} onChange={e => setTo(e.target.value)}/></label></div>}
        {search && invalidRange ? <p role="alert">{t.range}</p> : <>
          <div className="overflow-hidden rounded-lg border border-border bg-white shadow-sm">
            <div className="border-l-4 border-emerald-700 px-4 py-4 sm:px-6">
              <h2 className="break-words text-lg font-bold tracking-tight">{name.trim() || t.title}</h2>
              <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-3 tabular-nums">
                <div><dt className="text-xs font-semibold text-slate-600">{t.total}</dt>
                  <dd className="text-2xl font-black tracking-tight text-emerald-800">{total(search ? rows : series)}</dd></div>
                {!search && <div className="border-l border-border pl-5"><dt className="text-xs font-semibold text-slate-600">{t.day}</dt>
                  <dd className="text-2xl font-bold tracking-tight">{total(rows)}</dd></div>}
              </dl>
            </div>
            {rows.length ? <table className="w-full text-left tabular-nums">
              <thead className="border-y border-border bg-bg text-[11px] uppercase tracking-widest text-slate-600">
                <tr><th className="px-4 py-2 sm:px-6">{t.date}</th><th className="px-4 py-2 text-right sm:px-6">{t.value}</th></tr>
              </thead>
              <tbody className="divide-y divide-border">{rows.map(e => <tr key={e.id}>
                <td className="px-4 py-3 text-sm sm:px-6">{format(parseISO(e.date),'dd/MM/yyyy')}</td>
                <td className="px-4 py-3 text-right font-semibold sm:px-6">{display(e.amount)}</td>
              </tr>)}</tbody>
            </table> : <p className="flex items-center gap-3 border-t border-border px-4 py-4 text-sm text-slate-500 sm:px-6"><BookOpen size={18}/>{t.empty}</p>}
          </div>
        </>}
      </section>
    </div>
  </main>;
}
