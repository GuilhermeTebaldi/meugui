import { useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { addDays, addMonths, eachDayOfInterval, endOfMonth, format, parseISO, startOfMonth, startOfWeek } from 'date-fns';
import { it, ptBR } from 'date-fns/locale';

export default function ConeCalendar({ label, language, date, today, measured, markerLabel, onSelect }: {
  label: string; language: 'pt' | 'it'; date: string; today: string;
  markerLabel?: string; measured: Set<string>; onSelect: (date: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [month, setMonth] = useState(() => startOfMonth(parseISO(date || today)));
  const italian = language === 'it';
  const locale = italian ? it : ptBR;
  const savedLabel = markerLabel ?? (italian ? 'Cono registrato' : 'Cone registrado');
  const days = eachDayOfInterval({ start: month, end: endOfMonth(month) });
  const weekStart = startOfWeek(month, { locale });
  const offset = (month.getDay() - weekStart.getDay() + 7) % 7;
  const choose = (key: string) => {
    dialog.current?.close();
    onSelect(key);
  };
  const dot = <span aria-hidden="true" className={`block size-2 rounded-full ${markerLabel ? 'bg-emerald-700' : 'bg-blue-600'}`} />;

  return (
    <div>
      <span className="block text-sm font-medium text-neutral-500">{label}</span>
      <button type="button" aria-haspopup="dialog" aria-label={date ? label + ' ' + format(parseISO(date), 'dd/MM/yyyy') : label}
        onClick={() => { setMonth(startOfMonth(parseISO(date || today))); dialog.current?.showModal(); }}
        className="mt-1 flex items-center justify-between w-full min-h-11 rounded-xl border border-neutral-200 bg-white px-3 text-ink">
        {date ? format(parseISO(date), 'dd/MM/yyyy') : '—'}<CalendarDays size={19} className="text-teal-800" />
      </button>
      <dialog ref={dialog} aria-label={label} className="m-auto max-h-[90dvh] overflow-y-auto w-[94%] max-w-sm rounded-2xl bg-white p-3 text-ink shadow-xl backdrop:bg-black/30">
        <div className="flex items-center justify-between pl-2 text-sm text-neutral-500">
          {label}
          <button type="button" aria-label={italian ? 'Chiudi' : 'Fechar'} onClick={() => dialog.current?.close()} className="grid size-11 place-items-center"><X size={20} /></button>
        </div>
        <div className="flex items-center justify-between">
          <button type="button" aria-label={italian ? 'Mese precedente' : 'Mês anterior'} onClick={() => setMonth(addMonths(month, -1))} className="grid size-11 place-items-center"><ChevronLeft size={20} /></button>
          <strong aria-live="polite" className="capitalize">{format(month, 'MMMM yyyy', { locale })}</strong>
          <button type="button" aria-label={italian ? 'Mese successivo' : 'Próximo mês'} onClick={() => setMonth(addMonths(month, 1))} className="grid size-11 place-items-center"><ChevronRight size={20} /></button>
        </div>
        <div className="grid grid-cols-7 text-center">
          {days.slice(0, 7).map((_, index) => (
            <span key={index} className="py-2 text-xs uppercase text-neutral-500">{format(addDays(weekStart, index), 'EEEEE', { locale })}</span>
          ))}
          {days.map(day => {
            const key = format(day, 'yyyy-MM-dd');
            const saved = measured.has(key);
            return (
              <button type="button" key={key} style={day.getDate() === 1 ? { gridColumnStart: offset + 1 } : undefined}
                aria-current={key === today ? 'date' : undefined} aria-pressed={key === date}
                aria-label={format(day, 'd MMMM yyyy', { locale }) + (saved ? ', ' + savedLabel : '')}
                onClick={() => choose(key)}
                className="relative flex h-12 flex-col items-center justify-center gap-1 rounded-xl text-sm font-semibold hover:bg-neutral-100 aria-pressed:bg-teal-50 aria-pressed:text-teal-900 aria-pressed:ring-1 aria-pressed:ring-inset aria-pressed:ring-teal-600">
                {key === today && <X aria-hidden="true" className="absolute right-0.5 top-0.5 text-teal-800" size={12} strokeWidth={3} />}
                {day.getDate()}
                <span className="h-2">{saved && dot}</span>
              </button>
            );
          })}
        </div>
        <div className="mt-2 flex items-center justify-between border-t border-neutral-100 px-2 text-sm">
          <span className="flex items-center gap-2">{dot}{savedLabel}</span>
          <button type="button" onClick={() => choose(today)} className="flex min-h-11 items-center gap-1 px-2 font-semibold text-teal-800">
            <X size={14} strokeWidth={3} />{italian ? 'Oggi' : 'Hoje'}
          </button>
        </div>
      </dialog>
    </div>
  );
}
