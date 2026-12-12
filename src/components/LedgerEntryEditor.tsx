import { useEffect, useRef, useState } from 'react';
import { addDays, format, parseISO } from 'date-fns';
import ConeCalendar from './ConeCalendar';
import { IntervalFields, ledgerField, workLabels } from './LedgerHours';
import { intervalMinutes, parseAmount, workInterval, type Entry, type WorkInterval } from '../lib/ledger';

export default function LedgerEntryEditor({ language, entry, errorText, valueLabel, hint, onClose, onSave }: {
  language: 'pt' | 'it'; entry: Entry; errorText: string; valueLabel: string; hint: string; onClose: () => void;
  onSave: (amount: number, interval?: WorkInterval) => Promise<void>;
}) {
  const t = workLabels[language];
  const dialog = useRef<HTMLDialogElement>(null);
  const original = entry.interval;
  const day = original ? format(original.startedAt, 'yyyy-MM-dd') : entry.date;
  const [byTime, setByTime] = useState(Boolean(original));
  const [from, setFrom] = useState(original ? format(original.startedAt, 'HH:mm') : '');
  const [to, setTo] = useState(original ? format(original.endedAt, 'HH:mm') : '');
  // Ordinary shifts infer midnight. Longer shifts retain their actual end date.
  const [lastDay, setLastDay] = useState(() => {
    if (!original) return '';
    const actualDay = format(original.endedAt, 'yyyy-MM-dd');
    const inferred = to < from ? format(addDays(parseISO(day), 1), 'yyyy-MM-dd') : day;
    return actualDay === inferred ? '' : actualDay;
  });
  const [value, setValue] = useState(() => entry.unit === 'hours'
    ? Math.floor(entry.amount / 60) + ':' + String(entry.amount % 60).padStart(2, '0')
    : (entry.amount / 100).toFixed(2).replace('.', ','));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const span = byTime ? workInterval(day, from, to, lastDay, original) : null;
  const amount = byTime ? (span && Math.floor(intervalMinutes(span))) : parseAmount(value, entry.unit);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || amount === null) return;
    setBusy(true);
    try { await onSave(amount, span ?? undefined); }
    catch { setError(true); }
    finally { setBusy(false); }
  }
  return <dialog ref={dialog} onCancel={onClose} aria-label={t.edit}
    className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-xl bg-white p-5 text-ink shadow-xl backdrop:bg-black/40">
    <form onSubmit={submit} className="space-y-4">
      <div><h2 className="text-xl font-bold">{t.edit}</h2>
        <p className="mt-1 break-words text-sm text-slate-600">{entry.name} · {format(parseISO(entry.date), 'dd/MM/yyyy')}</p></div>
      {entry.unit === 'hours' && <div className="grid grid-cols-2 gap-1 rounded-lg bg-bg p-1">
        {[false, true].map(time => <button key={String(time)} type="button" aria-pressed={byTime === time} onClick={() => setByTime(time)}
          className="min-h-11 rounded-md px-2 text-sm font-bold aria-pressed:bg-emerald-800 aria-pressed:text-white">{time ? t.interval : t.value}</button>)}
      </div>}
      {byTime ? <>
        <IntervalFields language={language} from={from} to={to} onFrom={setFrom} onTo={setTo} interval={span}/>
        {lastDay && <ConeCalendar language={language} label={t.endDate} date={lastDay} today={format(new Date(), 'yyyy-MM-dd')}
          measured={new Set([day, lastDay])} markerLabel={t.interval} onSelect={setLastDay}/>}
      </> : <label className="block text-sm font-semibold">{valueLabel}
        <input aria-label={valueLabel} required className={ledgerField} value={value} inputMode={entry.unit === 'hours' ? 'text' : 'decimal'} onChange={e => setValue(e.target.value)}/>
        {entry.unit === 'hours' && <span className="mt-1 block text-xs font-normal text-slate-600">{hint}</span>}
      </label>}
      {error && <p role="alert" className="text-sm">{errorText}</p>}
      <div className="grid grid-cols-[0.85fr_1.15fr] gap-2">
        <button type="button" disabled={busy} onClick={onClose} className="min-h-12 rounded-md border border-border font-semibold">{t.cancel}</button>
        <button disabled={busy || amount === null} className="min-h-12 rounded-md bg-emerald-800 px-2 font-bold text-white disabled:opacity-45">{t.save}</button>
      </div>
    </form>
  </dialog>;
}
