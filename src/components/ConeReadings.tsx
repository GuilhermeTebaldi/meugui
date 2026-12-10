import { useState } from 'react';
import { ArrowLeft, Check, ChevronRight } from 'lucide-react';
import { format } from 'date-fns';
import type { NotesData } from '../types';
import { readConeNote, saveConeNote } from '../lib/cones';

const labels = {
  pt: { today: 'Cone de hoje', title: 'Registro de cones', back: 'Voltar', aerator: 'Aerador', date: 'Data da medição', save: 'Salvar medição', saved: 'Medição salva neste dispositivo', history: 'Histórico', empty: 'Nenhuma medição registrada.', error: 'Não foi possível salvar a medição.', discard: 'Sair sem salvar as alterações?', invalid: 'Informe os três valores entre 0 e 1000 mL/L.' },
  it: { today: 'Cono di oggi', title: 'Registro coni', back: 'Indietro', aerator: 'Aeratore', date: 'Data della misurazione', save: 'Salva misurazione', saved: 'Misurazione salvata su questo dispositivo', history: 'Storico', empty: 'Nessuna misurazione registrata.', error: 'Impossibile salvare la misurazione.', discard: 'Uscire senza salvare le modifiche?', invalid: 'Inserisci tutti e tre i valori tra 0 e 1000 mL/L.' },
};

export default function ConeReadings({ data, language, onChange, onBack, initialDate }: {
  data: NotesData; language: 'pt' | 'it'; onChange: (next: NotesData) => boolean;
  onBack: () => void; initialDate?: string;
}) {
  const t = labels[language];
  const today = format(new Date(), 'yyyy-MM-dd');
  const history = (data.documents ?? []).flatMap(note => {
    const record = readConeNote(note);
    return record ? [record] : [];
  }).sort((a, b) => b.date.localeCompare(a.date));
  const fieldsFor = (date: string) => history.find(item => item.date === date)?.values.map(String) ?? ['', '', ''];
  const [date, setDate] = useState(initialDate || today);
  const [values, setValues] = useState(() => fieldsFor(initialDate || today));
  const [status, setStatus] = useState<'saved' | 'error' | 'invalid' | null>(null);
  const dirty = values.some((value, index) => value !== fieldsFor(date)[index]);
  const canLeave = () => !dirty || window.confirm(t.discard);
  const selectDate = (next: string) => {
    if (!next || next === date || !canLeave()) return;
    setDate(next);
    setValues(fieldsFor(next));
    setStatus(null);
  };
  const submit = () => {
    if (values.some(value => !/^\d+$/.test(value) || Number(value) > 1000)) {
      setStatus('invalid');
      return;
    }
    try {
      if (onChange(saveConeNote(data, date, values.map(Number), language))) {
        setValues(values.map(value => String(Number(value))));
        setStatus('saved');
      }
      else setStatus('error');
    } catch { setStatus('error'); }
  };

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <button type="button" onClick={() => { if (canLeave()) onBack(); }} className="flex items-center gap-2 min-h-11 text-sm font-medium text-amber-700"><ArrowLeft size={20} />{t.back}</button>
      <h2 className="text-xl font-semibold text-ink">{date === today ? t.today : t.title}</h2>
      <form className="space-y-4" onSubmit={event => { event.preventDefault(); submit(); }}>
        <label className="block text-sm font-medium text-neutral-500">
          {t.date}
          <input type="date" required value={date} onChange={event => selectDate(event.target.value)} className="mt-1 block w-full min-w-0 min-h-11 rounded-xl border border-neutral-200 bg-white px-3 text-ink" />
        </label>
        <div className="relative w-full">
          <img src="/depurazione.svg" alt="" className="block w-full h-auto" />
          {values.map((value, index) => (
            <label key={index} className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1 w-[24%] text-center" style={{ left: `${24.444 + index * 25.556}%`, top: '33%' }}>
              <span className="whitespace-nowrap rounded-md bg-white/95 px-1.5 py-1 text-[11px] sm:text-sm font-semibold text-teal-900">{t.aerator} {index + 1}</span>
              <input aria-label={`${t.aerator} ${index + 1} (mL/L)`} type="number" inputMode="numeric" min="0" max="1000" step="1" required placeholder="—" value={value}
                onChange={event => { setValues(previous => previous.map((item, i) => i === index ? event.target.value : item)); setStatus(null); }}
                className="w-full min-w-0 min-h-12 rounded-lg border border-teal-200 bg-white px-1 text-center text-base font-semibold tabular-nums text-teal-950 outline-none focus:ring-2 focus:ring-teal-400" />
              <span className="text-[11px] text-white font-medium">mL/L</span>
            </label>
          ))}
        </div>
        <button type="submit" className="w-full flex items-center justify-center gap-2 min-h-12 rounded-xl bg-teal-700 text-white font-semibold hover:bg-teal-800"><Check size={19} />{t.save}</button>
        {status && <p role="status" className={`text-sm text-center ${status === 'saved' ? 'text-teal-700' : 'text-red-600'}`}>{t[status]}</p>}
      </form>
      <section>
        <h3 className="mb-2 text-sm font-semibold text-neutral-500">{t.history}</h3>
        {history.length === 0 && <p className="text-sm text-neutral-400">{t.empty}</p>}
        <div className="divide-y divide-neutral-100">
          {history.map(record => (
            <button type="button" key={record.date} onClick={() => selectDate(record.date)} className="w-full flex items-center gap-3 text-left py-3">
              <div className="flex-1 min-w-0"><p className="font-medium">{record.date.split('-').reverse().join('/')}</p><p className="text-xs text-neutral-500 mt-1">{record.values.map((value, i) => `${i + 1}: ${value}`).join(' · ')} mL/L</p></div><ChevronRight size={18} className="text-neutral-400" />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
