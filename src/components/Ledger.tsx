import { useEffect, useState } from 'react';
import { CalendarDays, FileText, Search, Plus, BookOpen, Check, Pencil, Trash2, Hash, Timer, Clock } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import ConeCalendar from './ConeCalendar';
import { editEntry, entryAmount, finishPunch, formatAmount, intervalMinutes, parseAmount, settingsKey, namePrefix, bookName, prefix, readEntries, readPunch, startPunch, workInterval, type Entry, type Punch, type Unit, type WorkInterval } from '../lib/ledger';
import { withLedgerLock } from '../lib/storage';
import { IntervalFields, ledgerField as field, PunchPanel, workLabels } from './LedgerHours';
import LedgerEntryEditor from './LedgerEntryEditor';

const labels = {
  it: { title: 'Registro valori', name: 'Nome del registro', example: 'Es. Ore di lavoro', hours: 'Ore', money: 'Denaro', number: 'Quantità', unit: 'Unità', value: 'Valore', date: 'Data', save: 'Registra', saved: 'Valore registrato', notes: 'Note', calendar: 'Calendario', search: 'Cerca per periodo', from: 'Dal', to: 'Al', total: 'Totale', day: 'Totale del giorno', empty: 'Nessun valore registrato.', marker: 'Valori registrati', invalid: 'Controlla il valore inserito.', range: 'La data finale deve seguire quella iniziale.', error: 'Impossibile accedere ai dati sul dispositivo.', hint: '2,50 = 2 h 30 min · 2:50 = 2 h 50 min' },
  pt: { title: 'Registro de valores', name: 'Nome do registro', example: 'Ex. Horas de trabalho', hours: 'Horas', money: 'Dinheiro', number: 'Quantidade', unit: 'Unidade', value: 'Valor', date: 'Data', save: 'Registrar', saved: 'Valor registrado', notes: 'Notas', calendar: 'Calendário', search: 'Buscar por período', from: 'De', to: 'Até', total: 'Total', day: 'Total do dia', empty: 'Nenhum valor registrado.', marker: 'Valores registrados', invalid: 'Confira o valor informado.', range: 'A data final deve ser igual ou posterior à inicial.', error: 'Não foi possível acessar os dados no dispositivo.', hint: '2,50 = 2 h 30 min · 2:50 = 2 h 50 min' }
};
const methods = [{ key: 'value', icon: Hash }, { key: 'punch', icon: Timer }, { key: 'interval', icon: Clock }] as const;
type Method = typeof methods[number]['key'];
const label = 'block min-w-0 text-xs font-semibold text-slate-600';
export default function Ledger({ language, punch, target, onPunchChange, onClose }: {
  language: 'pt' | 'it'; punch: Punch | null; target?: Entry | null; onPunchChange: (punch: Punch | null) => void; onClose: () => void;
}) {
  const t = labels[language];
  const w = workLabels[language];
  const today = format(new Date(), 'yyyy-MM-dd');
  const [entries, setEntries] = useState<Entry[]>([]);
  const [name, setName] = useState('');
  const [unit, setUnit] = useState<Unit>('hours');
  const [book, setBook] = useState('');
  const [fixedUnit, setFixedUnit] = useState<Unit | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [editingUnit, setEditingUnit] = useState(false);
  const [pencil, setPencil] = useState<'name' | 'unit' | null>(null);
  const [value, setValue] = useState('');
  const [method, setMethod] = useState<Method | null>('punch');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [selectedEntry, setSelectedEntry] = useState('');
  const [editingEntry, setEditingEntry] = useState<Entry | null>(null);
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
        if (initial) {
          const prefs = JSON.parse(localStorage.getItem(settingsKey) || 'null');
          const selected = target?.book ?? prefs?.book ?? saved[0]?.book ?? '';
          const confirmed = target?.unit ?? (prefs ? prefs.unit : saved[0]?.unit);
          setBook(selected); setName(bookName(localStorage, selected));
          setFixedUnit(confirmed ?? null); setUnit(confirmed ?? 'hours');
          if (target && !punch) { setDate(target.date); setSearch(false); setMethod(null); setSelectedEntry(target.id); }
        }
      } catch { setMessage(t.error); }
    }
    refresh(true);
    const update = (e: StorageEvent) => { if (!e.key || e.key.startsWith(prefix) || e.key.startsWith(namePrefix)) refresh(false); };
    const resume = () => { if (!document.hidden) refresh(false); };
    window.addEventListener('storage', update);
    window.addEventListener('pageshow', resume);
    document.addEventListener('visibilitychange', resume);
    return () => {
      window.removeEventListener('storage', update);
      window.removeEventListener('pageshow', resume);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [t, target]);
  useEffect(() => {
    if (!punch) return;
    setBook(punch.book); setName(punch.name); setUnit('hours'); setFixedUnit('hours'); setDate(punch.date);
    setEditingName(false); setEditingUnit(false); setEditingEntry(null); setPencil(null); setMethod('punch');
    setSearch(false); setMessage('');
  }, [punch]);
  useEffect(() => {
    if (!target || punch || !entries.some(e => e.id === target.id)) return;
    document.getElementById('ledger-entry-' + target.id)?.scrollIntoView({ block: 'center' });
  }, [target, punch, entries]);
  const currentName = book ? bookName(localStorage, book) : '';
  const ready = Boolean(book && fixedUnit && !editingName && !editingUnit);
  const panel = punch ? 'punch' : ready ? (unit === 'hours' ? method : 'value') : null;
  const interval = panel === 'interval' ? workInterval(date, startTime, endTime) : null;
  const series = entries.filter(e => e.unit === unit && e.book?.toLowerCase() === book.toLowerCase());
  const marked = new Set(series.map(e => e.date));
  const confirmLabel = language === 'it' ? 'Conferma' : 'Confirmar';
  const editLabel = language === 'it' ? 'Modifica' : 'Editar';
  const removeLabel = language === 'it' ? 'Elimina' : 'Excluir';
  function confirmSetting(kind: 'name' | 'unit') {
    const nextName = name.trim();
    if (kind === 'name' && !nextName) return;
    try {
      const match = entries.find(e => e.name.toLowerCase() === nextName.toLowerCase());
      if (kind === 'name' && book && match && match.book?.toLowerCase() !== book.toLowerCase()) {
        setMessage(language === 'it' ? 'Nome già utilizzato.' : 'Nome já utilizado.'); return;
      }
      const nextBook = kind === 'name' ? book || match?.book || nextName : book;
      const nextUnit = kind === 'unit' ? unit : fixedUnit;
      if (kind === 'name') localStorage.setItem(namePrefix + nextBook.toLowerCase(), nextName);
      localStorage.setItem(settingsKey, JSON.stringify({ book: nextBook, unit: nextUnit }));
      setBook(nextBook); setFixedUnit(nextUnit);
      if (kind === 'name') { setName(nextName); setEditingName(false); }
      else setEditingUnit(false);
      setEntries(readEntries(localStorage)); setPencil(null); setMessage('');
      setMethod(null);
    } catch { setMessage(t.error); }
  }
  function selectBook(key: string) {
    const entry = entries.find(e => e.id === key);
    const selected = entry?.book || '';
    try {
      localStorage.setItem(settingsKey, JSON.stringify({ book: selected, unit: entry?.unit ?? null }));
      setBook(selected); setName(entry?.name || ''); setUnit(entry?.unit ?? 'hours'); setFixedUnit(entry?.unit ?? null);
      setEditingName(false); setEditingUnit(false); setPencil(null); setMessage(''); setValue('');
      setMethod(null); setStartTime(''); setEndTime('');
    } catch { setMessage(t.error); }
  }
  async function remove(entry: Entry) {
    if (!window.confirm(removeLabel + ' ' + display(entryAmount(entry)) + ' · ' + format(parseISO(entry.date), 'dd/MM/yyyy') + '?')) return;
    try {
      await withLedgerLock(() => localStorage.removeItem(prefix + entry.id));
      setEntries(readEntries(localStorage)); setSelectedEntry(''); setMessage('');
    } catch { setMessage(t.error); }
  }
  async function saveCorrection(amount: number, span?: WorkInterval) {
    if (!editingEntry) return;
    const saved = await withLedgerLock(() => editEntry(localStorage, editingEntry, amount, span));
    setEntries(readEntries(localStorage)); setEditingEntry(null); setSelectedEntry('');
    setMessage(saved ? w.updated : w.changed);
  }
  const invalidRange = !!(from && to && from > to);
  const rows = series.filter(e => search ? (!from || e.date >= from) && (!to || e.date <= to) : e.date === date)
    .sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created);
  const display = (amount: number) => formatAmount(amount, unit, language === 'it' ? 'it-IT' : 'pt-BR');
  const total = (list: Entry[]) => display(list.reduce((sum, entry) => sum + entryAmount(entry), 0));
  function showSaved(entry: Entry) {
    setEntries(readEntries(localStorage)); setDate(entry.date); setValue(''); setStartTime(''); setEndTime('');
    setSearch(false); setSelectedEntry(''); setMethod(null);
    setMessage(t.saved + ' · ' + formatAmount(entryAmount(entry), entry.unit, language));
  }
  async function confirmPunch() {
    try {
      if (punch) {
        const entry = await withLedgerLock(() => finishPunch(localStorage, punch.id, Date.now()));
        onPunchChange(readPunch(localStorage));
        if (entry) showSaved(entry);
      } else if (ready && unit === 'hours') {
        const running = await withLedgerLock(() => startPunch(localStorage, book, currentName, Date.now()));
        onPunchChange(running);
      }
    } catch (error) {
      setMessage(error instanceof RangeError ? w.invalid : t.error);
    }
  }
  function save(event: React.FormEvent) {
    event.preventDefault();
    if (!ready || (panel !== 'interval' && panel !== 'value')) return;
    const amount = panel === 'interval' ? interval && Math.floor(intervalMinutes(interval)) : parseAmount(value, unit);
    if (amount === null) { setMessage(panel === 'interval' ? w.invalid : t.invalid); return; }
    try {
      const entry: Entry = { id: crypto.randomUUID(), created: Date.now(), date, book, name: currentName, unit, amount, interval: interval ?? undefined };
      localStorage.setItem(prefix + entry.id, JSON.stringify(entry));
      showSaved(entry);
    } catch { setMessage(t.error); }
  }
  const dayPicker = <ConeCalendar label={t.calendar} language={language} date={date} today={today} measured={marked}
    markerLabel={t.marker} onSelect={day => { setDate(day); setSearch(false); setMessage(''); }}/>;
  return <main className="app-shell app-scroll overflow-y-auto bg-bg text-ink">
    <div className="mx-auto max-w-5xl pb-[max(2rem,env(safe-area-inset-bottom))] md:px-8 md:pt-8">
      <form onSubmit={save} className="grid gap-4 border-t-4 border-t-emerald-700 border-b border-border bg-white px-4 pb-5 pt-4 sm:px-7 md:grid-cols-2 md:rounded-lg md:border md:border-t-4 md:shadow-sm">
        <div className="mb-1 flex items-center justify-between gap-2 border-b border-border pb-3 md:col-span-2"><h1 className="text-2xl font-black uppercase leading-tight tracking-tight md:text-3xl">{t.title}</h1>
          <button type="button" onClick={onClose} className="flex min-h-11 items-center gap-2 rounded-md border border-border bg-bg px-3 text-xs font-bold uppercase tracking-wide"><FileText size={17}/>{t.notes}</button></div>
        {punch ? <p className="break-words font-bold text-emerald-950 md:col-span-2">{bookName(localStorage, punch.book)} · {t.hours}</p>
        : <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-2 md:col-span-2">
          {(['name','unit'] as const).map(kind => {
            const isName = kind === 'name';
            const unlocked = isName ? !book || editingName : !fixedUnit || editingUnit;
            const caption = isName ? t.name : t.unit;
            return <div key={kind} className="min-w-0">
              <span className={label}>{caption}</span>
              <div className="mt-1 flex min-w-0 items-center gap-1">
                {unlocked ? <>
                  {isName ? <input aria-label={caption} maxLength={100} list="ledger-names" placeholder={t.example} className={field}
                    value={name} onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); confirmSetting(kind); } }}/>
                    : <select aria-label={caption} className={field} value={unit} onChange={e => setUnit(e.target.value as Unit)}>
                      {(['hours','money','number'] as const).map(u => <option key={u} value={u}>{t[u]}</option>)}</select>}
                  <button type="button" aria-label={confirmLabel + ' ' + caption} disabled={isName && !name.trim()}
                    className="grid h-11 w-9 shrink-0 place-items-center rounded-md bg-emerald-50 text-emerald-800 disabled:opacity-40"
                    onClick={() => confirmSetting(kind)}><Check size={17}/></button>
                </> : <>
                  <button type="button" aria-expanded={pencil === kind} onClick={() => setPencil(pencil === kind ? null : kind)}
                    className="min-h-11 min-w-0 break-words text-left font-semibold">{isName ? currentName : t[unit]}</button>
                  {pencil === kind && <button type="button" aria-label={editLabel + ' ' + caption}
                    onClick={() => { if (isName) setEditingName(true); else setEditingUnit(true); setPencil(null); }}
                    className="grid size-10 shrink-0 place-items-center text-emerald-800"><Pencil size={14}/></button>}
                </>}
              </div>
            </div>;
          })}
          {editingName && <select aria-label={language === 'it' ? 'Cambia registro' : 'Trocar registro'} className={field + ' col-span-2'}
            value="" onChange={e => selectBook(e.target.value)}>
            <option value="" disabled>{language === 'it' ? 'Cambia registro' : 'Trocar registro'}</option>
            <option value="new">{language === 'it' ? 'Nuovo registro' : 'Novo registro'}</option>
            {entries.filter((e,i) => entries.findIndex(item => item.book?.toLowerCase() === e.book?.toLowerCase() && item.unit === e.unit) === i)
              .map(e => <option key={e.id} value={e.id}>{e.name} · {t[e.unit]}</option>)}
          </select>}
          <datalist id="ledger-names">{[...new Set(entries.map(e => e.name))].map(n => <option key={n} value={n}/>)}</datalist>
        </div>}
        {!punch && <fieldset className="min-w-0 md:col-span-2">
          <legend className="mb-2 text-base font-bold">{w.method}</legend>
          <div className={unit === 'hours' ? 'grid grid-cols-3 gap-2' : 'grid'}>
            {methods.filter(m => unit === 'hours' || m.key === 'value').map(({ key, icon: Icon }) =>
              <button key={key} type="button" disabled={!ready} aria-expanded={panel === key} aria-controls="ledger-method-panel"
                onClick={() => { setMethod(panel === key ? null : key); setMessage(''); }}
                className="flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-lg border border-border bg-white px-1 text-center text-sm font-bold leading-tight text-ink hover:border-emerald-700 aria-expanded:border-emerald-800 aria-expanded:bg-emerald-50 aria-expanded:text-emerald-900 disabled:opacity-50">
                <Icon size={21} aria-hidden="true"/>{w[key]}
              </button>)}
          </div>
          {!ready && <p className="mt-2 text-sm text-slate-600">{w.setup}</p>}
        </fieldset>}
        <div id="ledger-method-panel" hidden={!panel} className="min-w-0 md:col-span-2">
          {panel === 'punch' && <PunchPanel key={punch?.id || 'start'} language={language} punch={punch} onConfirm={confirmPunch}/>}
          {(panel === 'interval' || panel === 'value') && <div className="grid min-w-0 gap-4 rounded-lg border border-border bg-bg p-3 sm:grid-cols-2 sm:p-4">
            {panel === 'interval' ? <IntervalFields language={language} from={startTime} to={endTime} onFrom={setStartTime} onTo={setEndTime} interval={interval}/>
              : <div><label className={label}>{t.value}<input required placeholder="0" className={field + ' font-bold tabular-nums'} value={value} inputMode={unit === 'hours' ? 'text' : 'decimal'} onChange={e => { setValue(e.target.value); setMessage(''); }}/></label>
                {unit === 'hours' && <p className="mt-1.5 text-xs text-slate-600">{t.hint}</p>}</div>}
            <div className="min-w-0 [&>div>button]:rounded-md">{dayPicker}</div>
            <button disabled={panel === 'interval' ? !interval : !value.trim()} className="flex min-h-12 items-center justify-center gap-2 rounded-md bg-emerald-800 px-4 font-bold text-white disabled:opacity-45 sm:col-span-2">
              <Plus size={17}/>{t.save}
            </button>
          </div>}
        </div>
        {message && <p role="status" className="text-sm font-semibold md:col-span-2">{message}</p>}
      </form>
      <section className="space-y-4 px-4 pt-5 sm:px-7 md:px-0 md:pt-7">
        <div className="flex gap-5 border-b border-border">{[false,true].map(mode => <button key={String(mode)} type="button" aria-pressed={search === mode}
          className="flex min-h-11 items-center gap-2 border-b-2 border-transparent px-1 text-xs font-bold uppercase tracking-wide text-slate-500 aria-pressed:border-emerald-700 aria-pressed:text-emerald-800"
          onClick={() => setSearch(mode)}>{mode ? <Search size={16}/> : <CalendarDays size={16}/>}{mode ? t.search : language === 'it' ? 'Giorno' : 'Dia'}</button>)}</div>
        {!search && !panel && <div className="max-w-xs">{dayPicker}</div>}
        {search && <div className="grid min-w-0 grid-cols-2 gap-2">
          <ConeCalendar label={t.from} language={language} date={from} today={today} measured={marked} markerLabel={t.marker} onSelect={setFrom}/>
          <ConeCalendar label={t.to} language={language} date={to} today={today} measured={marked} markerLabel={t.marker} onSelect={setTo}/>
          {(from || to) && <button type="button" className="col-span-2 justify-self-end text-sm font-semibold text-emerald-800"
            onClick={() => { setFrom(''); setTo(''); }}>{language === 'it' ? 'Azzera periodo' : 'Limpar período'}</button>}
        </div>}
        {search && invalidRange ? <p role="alert">{t.range}</p> : <>
          <div className="overflow-hidden rounded-lg border border-border bg-white shadow-sm">
            <div className="border-l-4 border-emerald-700 px-4 py-4 sm:px-6">
              <h2 className="break-words text-lg font-bold tracking-tight">{currentName || t.title}</h2>
              <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-3 tabular-nums">
                <div><dt className="text-xs font-semibold text-slate-600">{t.total}</dt>
                  <dd className="text-2xl font-black tracking-tight text-emerald-800">{total(search ? rows : series)}</dd></div>
                {!search && <div className="border-l border-border pl-5"><dt className="text-xs font-semibold text-slate-600">{t.day}</dt>
                  <dd className="text-2xl font-bold tracking-tight">{total(rows)}</dd></div>}
              </dl>
            </div>
            {rows.length ? <table className="w-full text-left tabular-nums">
              <thead className="border-y border-border bg-bg text-[11px] uppercase tracking-widest text-slate-600">
                <tr><th className="px-4 py-2 sm:px-6">{t.date}</th><th className="px-4 py-2 text-right sm:px-6">{t.value}</th><th className="w-11"><span className="sr-only">{removeLabel}</span></th></tr>
              </thead>
              <tbody className="divide-y divide-border">{rows.map(e => <tr key={e.id} id={'ledger-entry-' + e.id} className={selectedEntry === e.id ? 'bg-emerald-50' : ''}>
                <td className="px-3 py-2 text-sm sm:px-6">{format(parseISO(e.date),'dd/MM/yyyy')}
                  {e.interval && <span className="block text-xs text-slate-600">{format(e.interval.startedAt, 'HH:mm')} – {format(e.interval.endedAt,
                    format(e.interval.startedAt, 'yyyy-MM-dd') === format(e.interval.endedAt, 'yyyy-MM-dd') ? 'HH:mm' : 'dd/MM HH:mm')}</span>}
                </td>
                <td className="px-2 py-1 text-right sm:px-6">
                  <button type="button" aria-expanded={selectedEntry === e.id} onClick={() => setSelectedEntry(selectedEntry === e.id ? '' : e.id)}
                    className="min-h-11 text-right font-semibold text-emerald-900 underline decoration-dotted underline-offset-4">{display(entryAmount(e))}</button>
                  {selectedEntry === e.id && <button type="button" aria-label={w.edit} onClick={() => setEditingEntry(e)}
                    className="ml-auto flex min-h-11 items-center gap-1 rounded px-2 text-sm font-bold text-emerald-800"><Pencil size={14}/>{editLabel}</button>}
                </td>
                <td><button type="button" aria-label={removeLabel + ' ' + display(entryAmount(e))} onClick={() => remove(e)}
                  className="grid size-11 place-items-center text-slate-500 hover:text-red-700"><Trash2 size={15}/></button></td>
              </tr>)}</tbody>
            </table> : <p className="flex items-center gap-3 border-t border-border px-4 py-4 text-sm text-slate-500 sm:px-6"><BookOpen size={18}/>{t.empty}</p>}
          </div>
        </>}
      </section>
      {editingEntry && <LedgerEntryEditor key={editingEntry.id} language={language} entry={editingEntry} errorText={t.error}
        valueLabel={t.value} hint={t.hint} onSave={saveCorrection} onClose={() => setEditingEntry(null)}/>}
    </div>
  </main>;
}
