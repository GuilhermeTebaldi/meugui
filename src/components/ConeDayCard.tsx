import { ChevronRight } from 'lucide-react';
import type { ConeReading } from '../lib/cones';
import { ConePhotoStrip } from './ConePhotos';

export default function ConeDayCard({ reading, language, title, onOpen, onView }: {
  reading: ConeReading; language: 'pt' | 'it'; title: string; onOpen: () => void; onView: (src: string) => void;
}) {
  const aerator = language === 'it' ? 'Aeratore' : 'Aerador';
  return <article aria-label={title} className="min-w-0 overflow-hidden rounded-xl border border-teal-200 bg-white shadow-sm">
    <button type="button" onClick={onOpen} className="flex min-h-16 w-full items-center gap-3 bg-teal-50/50 p-3 text-left hover:bg-teal-50">
      <img src="/depurazione.svg" alt="" className="h-[4.5rem] w-16 shrink-0 rounded-lg bg-white object-contain" />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-teal-950">{title}</span>
        <span className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
          {reading.values.map((value, i) => <span key={i} className="flex flex-col">
            <span className="text-[11px] text-slate-600">{aerator} {i + 1}</span>
            <span className="text-sm font-semibold tabular-nums text-teal-900">{value} <span className="text-[10px] font-normal">mL/L</span></span>
          </span>)}
        </span>
      </span>
      <ChevronRight size={17} aria-hidden="true" className="shrink-0 text-teal-700" />
    </button>
    {reading.photoIds?.length > 0 && <ConePhotoStrip ids={reading.photoIds} language={language} onView={onView} />}
  </article>;
}
