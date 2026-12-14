import { useEffect, useRef, useState } from 'react';
import { Play, Square } from 'lucide-react';
import { format } from 'date-fns';
import { formatAmount, intervalMinutes, type Punch, type WorkInterval } from '../lib/ledger';

export const workLabels = {
  pt: {
    method: 'Como deseja registrar?', value: 'Por valor', punch: 'Bater ponto', interval: 'Início e fim',
    setup: 'Confirme o nome e a unidade acima.', start: 'Início', end: 'Fim', duration: 'Duração',
    invalid: 'Confira os horários de início e fim.', endDate: 'Data de fim',
    clockHelp: 'O tempo continua contando com o aplicativo fechado.', running: 'Ponto em andamento',
    clockIn: 'Iniciar ponto', clockOut: 'Finalizar ponto', confirmStart: 'Confirmar início',
    confirmEnd: 'Confirmar fim', cancel: 'Cancelar', edit: 'Editar lançamento', save: 'Salvar correção',
    updated: 'Lançamento atualizado', changed: 'Este lançamento já foi alterado ou excluído.',
  },
  it: {
    method: 'Come vuoi registrare?', value: 'Valore', punch: 'Timbra', interval: 'Inizio e fine',
    setup: 'Conferma il nome e l’unità qui sopra.', start: 'Inizio', end: 'Fine', duration: 'Durata',
    invalid: 'Controlla gli orari di inizio e fine.', endDate: 'Data di fine',
    clockHelp: 'Il tempo continua a scorrere anche con l’app chiusa.', running: 'Timbratura in corso',
    clockIn: 'Timbra entrata', clockOut: 'Timbra uscita', confirmStart: 'Conferma entrata',
    confirmEnd: 'Conferma uscita', cancel: 'Annulla', edit: 'Modifica registrazione', save: 'Salva modifica',
    updated: 'Registrazione aggiornata', changed: 'Questa registrazione è già stata modificata o eliminata.',
  },
};

type Language = keyof typeof workLabels;
export const ledgerField = 'mt-1.5 block min-h-11 w-full min-w-0 rounded-md border border-border bg-white px-3 text-base font-medium text-ink focus:border-emerald-700 focus:outline-2 focus:outline-emerald-700';

export function IntervalFields({ language, from, to, onFrom, onTo, interval }: {
  language: Language; from: string; to: string; onFrom: (value: string) => void; onTo: (value: string) => void; interval: WorkInterval | null;
}) {
  const t = workLabels[language];
  return <div className="@container w-full min-w-0 max-w-full space-y-2">
    <div className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)] gap-3 @[26rem]:grid-cols-[repeat(2,minmax(0,1fr))]">
      <label className="min-w-0 text-sm font-semibold">{t.start}
        <input required type="time" className={ledgerField + " box-border max-w-full appearance-none px-2 [&::-webkit-date-and-time-value]:text-left"} value={from} onChange={e => onFrom(e.target.value)}/>
      </label>
      <label className="min-w-0 text-sm font-semibold">{t.end}
        <input required type="time" className={ledgerField + " box-border max-w-full appearance-none px-2 [&::-webkit-date-and-time-value]:text-left"} value={to} onChange={e => onTo(e.target.value)}/>
      </label>
    </div>
    {from && to && <p aria-live="polite" className="text-sm font-semibold text-emerald-900">
      {interval ? t.duration + ' · ' + formatAmount(intervalMinutes(interval), 'hours', language) : t.invalid}
      {interval && format(interval.startedAt, 'yyyy-MM-dd') !== format(interval.endedAt, 'yyyy-MM-dd') &&
        <span className="block font-normal">{t.end} · {format(interval.endedAt, 'dd/MM/yyyy')}</span>}
    </p>}
  </div>;
}

export function PunchPanel({ language, punch, onConfirm }: {
  language: Language; punch: Punch | null; onConfirm: () => Promise<void>;
}) {
  const t = workLabels[language];
  const [now, setNow] = useState(Date.now);
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLElement>(null);
  const submitting = useRef(false);
  const startedAt = punch?.startedAt;
  useEffect(() => {
    if (startedAt === undefined) return;
    const update = () => setNow(Date.now());
    const resume = () => {
      if (document.hidden) return;
      update();
      panel.current?.scrollIntoView({ block: 'nearest' });
    };
    resume();
    const timer = window.setInterval(update, 1000);
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('pageshow', resume);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('pageshow', resume);
    };
  }, [startedAt]);
  const seconds = Math.max(0, Math.floor((now - (startedAt ?? now)) / 1000));
  const elapsed = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(part => String(part).padStart(2, '0')).join(':');
  const confirmText = punch ? t.confirmEnd : t.confirmStart;
  async function confirm() {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    try { await onConfirm(); } finally {
      submitting.current = false;
      setBusy(false);
      dialog.current?.close();
    }
  }
  return <section ref={panel} className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 sm:p-5">
    {punch ? <div className="mb-4">
      <p className="flex items-center gap-2 text-sm font-bold text-emerald-900"><span className="size-2.5 rounded-full bg-emerald-700"/>{t.running}</p>
      <p role="timer" aria-label={t.duration} className="my-1 text-[2.75rem] font-bold leading-tight tracking-tight tabular-nums text-emerald-950">{elapsed}</p>
      <p className="text-sm text-emerald-950">{t.start} · {format(punch.startedAt, 'dd/MM · HH:mm')}</p>
    </div> : <p className="mb-3 text-sm text-emerald-950">{t.clockHelp}</p>}
    <button type="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}
      className="flex min-h-14 w-full items-center justify-center gap-3 rounded-lg bg-emerald-800 px-3 font-bold text-white hover:bg-emerald-900">
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white text-emerald-800">
        {punch ? <Square size={13} fill="currentColor"/> : <Play size={15} fill="currentColor"/>}
      </span>{punch ? t.clockOut : t.clockIn}
    </button>
    <dialog ref={dialog} aria-label={confirmText} className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl border border-border bg-white p-5 text-ink shadow-xl backdrop:bg-black/40">
      <h2 className="text-xl font-bold">{confirmText}?</h2>
      {punch && <p className="mt-2 text-sm">{t.duration} · {elapsed}</p>}
      <div className="mt-5 grid grid-cols-2 gap-2">
        <button type="button" disabled={busy} onClick={() => dialog.current?.close()} className="min-h-12 rounded-md border border-border px-2 font-semibold">{t.cancel}</button>
        <button type="button" disabled={busy} onClick={confirm} className="min-h-12 rounded-md bg-emerald-800 px-2 font-bold text-white">{confirmText}</button>
      </div>
    </dialog>
  </section>;
}
