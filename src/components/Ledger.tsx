import { useEffect, useState } from 'react';
import { CalendarDays, FileText, Search } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import ConeCalendar from './ConeCalendar';
import { formatAmount, parseAmount, prefix, readEntries, type Entry, type Unit } from '../lib/ledger';

const labels = {
  it: { title: 'Registro valori', name: 'Nome del registro', example: 'Es. Ore di lavoro', hours: 'Ore', money: 'Denaro', number: 'Quantità', unit: 'Unità', value: 'Valore', date: 'Data', save: 'Registra', saved: 'Valore registrato', notes: 'Note', calendar: 'Calendario', search: 'Cerca per periodo', from: 'Dal', to: 'Al', total: 'Totale', day: 'Totale del giorno', empty: 'Nessun valore registrato.', marker: 'Valori registrati', invalid: 'Controlla il valore inserito.', range: 'La data finale deve seguire quella iniziale.', error: 'Impossibile accedere ai dati sul dispositivo.', hint: '2,50 = 2 h 30 min · 2:50 = 2 h 50 min' },
  pt: { title: 'Registro de valores', name: 'Nome do registro', example: 'Ex. Horas de trabalho', hours: 'Horas', money: 'Dinheiro', number: 'Quantidade', unit: 'Unidade', value: 'Valor', date: 'Data', save: 'Registrar', saved: 'Valor registrado', notes: 'Notas', calendar: 'Calendário', search: 'Buscar por período', from: 'De', to: 'Até', total: 'Total', day: 'Total do dia', empty: 'Nenhum valor registrado.', marker: 'Valores registrados', invalid: 'Confira o valor informado.', range: 'A data final deve ser igual ou posterior à inicial.', error: 'Não foi possível acessar os dados no dispositivo.', hint: '2,50 = 2 h 30 min · 2:50 = 2 h 50 min' }
};
const field = 'mt-1 block w-full min-w-0 rounded border border-emerald-300 bg-white p-2 text-emerald-950';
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
  return <main className="app-shell app-scroll overflow-y-auto bg-emerald-50 text-emerald-950">
    <div className="mx-auto max-w-2xl pb-12">
      <form onSubmit={save} className="space-y-3 border-b-2 border-emerald-700 bg-emerald-100 p-4">
        <div className="flex items-center justify-between"><h1 className="text-xl font-bold">{t.title}</h1>
          <button type="button" onClick={onClose} className="flex min-h-11 items-center gap-2 rounded border border-emerald-700 px-3 font-semibold"><FileText size={17}/>{t.notes}</button></div>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          <label>{t.name}<input required maxLength={100} list="ledger-names" placeholder={t.example} className={field} value={name} onChange={e => {
            const next = e.target.value; setName(next);
            const previous = entries.find(item => item.name.toLowerCase() === next.trim().toLowerCase());
            if (previous) setUnit(previous.unit);
            setMessage('');
          }}/></label>
          <datalist id="ledger-names">{names.map(n => <option key={n} value={n}/>)}</datalist>
          <label>{t.unit}<select className={field} value={unit} onChange={e => { setUnit(e.target.value as Unit); setMessage(''); }}>
            {(['hours','money','number'] as const).map(u => <option key={u} value={u}>{t[u]}</option>)}</select></label>
        </div>
        <label className="block">{t.value}<input required className={field} value={value} inputMode={unit === 'hours' ? 'text' : 'decimal'} onChange={e => { setValue(e.target.value); setMessage(''); }}/></label>
        {unit === 'hours' && <p className="text-sm">{t.hint}</p>}
        <ConeCalendar label={t.calendar} language={language} date={date} today={today} measured={new Set(series.map(e => e.date))}
          markerLabel={t.marker} onSelect={day => { setDate(day); setSearch(false); setMessage(''); }}/>
        <button className="w-full rounded bg-emerald-800 p-3 font-bold uppercase text-white">{t.save}</button>
        {message && <p role="status">{message}</p>}
      </form>
      <section className="space-y-4 p-4">
        <div className="flex gap-2">{[false,true].map(mode => <button key={String(mode)} type="button" aria-pressed={search === mode}
          className="flex min-h-11 items-center gap-2 rounded border border-emerald-600 px-3 aria-pressed:bg-emerald-800 aria-pressed:text-white"
          onClick={() => setSearch(mode)}>{mode ? <Search size={16}/> : <CalendarDays size={16}/>}{mode ? t.search : t.date}</button>)}</div>
        {search && <div className="grid grid-cols-2 gap-3"><label>{t.from}<input className={field} type="date" value={from} max={to || undefined} onChange={e => setFrom(e.target.value)}/></label>
          <label>{t.to}<input className={field} type="date" value={to} min={from || undefined} onChange={e => setTo(e.target.value)}/></label></div>}
        {search && invalidRange ? <p role="alert">{t.range}</p> : <>
          <h2 className="break-words text-xl font-bold">{name.trim() || t.title}</h2>
          <table className="w-full bg-white text-left tabular-nums"><thead><tr className="border-b border-emerald-300"><th className="p-2">{t.date}</th><th className="p-2 text-right">{t.value}</th></tr></thead>
          <tbody>{rows.map(e => <tr key={e.id} className="border-b border-emerald-100"><td className="p-2">{format(parseISO(e.date),'dd/MM/yyyy')}</td><td className="p-2 text-right">{display(e.amount)}</td></tr>)}</tbody></table>
          {!rows.length && <p>{t.empty}</p>}
          {!search && <p>{t.day} · {total(rows)}</p>}
          <p className="flex justify-between rounded bg-emerald-800 p-3 font-bold text-white"><span>{t.total}</span>{total(search ? rows : series)}</p>
        </>}
      </section>
    </div>
  </main>;
}
