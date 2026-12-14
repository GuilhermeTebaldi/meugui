import { useEffect, useRef, useState } from 'react';
import { Camera, ChevronRight, Replace, Trash2, X } from 'lucide-react';
import { getConePhoto, type ConePhoto } from '../lib/storage';
import { prepareImages } from '../lib/photos';
import PhotoPicker from './PhotoPicker';

const labels = {
  pt: { title: 'Fotos da medição', add: 'Adicionar foto', replace: 'Trocar foto', remove: 'Excluir foto', close: 'Concluir', invalid: 'Não foi possível abrir uma das fotos.', loadError: 'Tentar carregar fotos novamente', loading: 'Carregando fotos…' },
  it: { title: 'Foto della misurazione', add: 'Aggiungi foto', replace: 'Sostituisci foto', remove: 'Elimina foto', close: 'Fine', invalid: 'Impossibile aprire una delle foto.', loadError: 'Riprova a caricare le foto', loading: 'Caricamento foto…' },
};

export function useConePhotos(ids?: string[]) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ ids: string[]; photos: ConePhoto[]; error: boolean } | null>(null);
  useEffect(() => {
    if (!ids?.length) return;
    let active = true;
    Promise.all(ids.map(getConePhoto)).then(
      photos => { if (active) setResult({ ids, photos, error: false }); },
      () => { if (active) setResult({ ids, photos: [], error: true }); },
    );
    return () => { active = false; };
  }, [ids, attempt]);
  const current = result?.ids === ids ? result : null;
  return {
    photos: current?.photos ?? [], loading: Boolean(ids?.length && !current), error: Boolean(current?.error),
    retry: () => { setResult(null); setAttempt(value => value + 1); },
  };
}

export function ConePhotoStrip({ ids, language, onView }: {
  ids: string[]; language: 'pt' | 'it'; onView: (src: string) => void;
}) {
  const { photos, error, loading, retry } = useConePhotos(ids);
  const t = labels[language];
  if (error) return <button type="button" onClick={retry} className="min-h-11 px-4 text-sm text-teal-800">{t.loadError}</button>;
  if (loading) return <p role="status" className="px-4 pb-3 text-sm text-neutral-500">{t.loading}</p>;
  return <div aria-label={t.title} className="flex gap-2 overflow-x-auto border-t border-teal-100 px-3 py-2.5">
    {photos.map(({ id, src }, index) => <button key={id} type="button" onClick={() => onView(src)}
      className="shrink-0 overflow-hidden rounded-lg bg-teal-50 cursor-zoom-in focus-visible:ring-2 focus-visible:ring-teal-700">
      <img src={src} alt={`Foto ${index + 1} / ${photos.length}`} loading="lazy" className="h-16 w-20 object-cover" />
    </button>)}
  </div>;
}

export function ConePhotoBar({ language, photos, loading, error, retry, busy, onBusy, onChange }: {
  language: 'pt' | 'it'; photos: ConePhoto[]; loading: boolean; error: boolean; retry: () => void;
  busy: boolean; onBusy: (busy: boolean) => void; onChange: (photos: ConePhoto[]) => void;
}) {
  const t = labels[language];
  const dialog = useRef<HTMLDialogElement>(null);
  const replacement = useRef<HTMLInputElement>(null);
  const [index, setIndex] = useState(0);
  const [invalid, setInvalid] = useState(false);
  const active = photos[Math.min(index, photos.length - 1)];
  const pick = async (files: File[], replace?: ConePhoto) => {
    if (!files.length || busy) return;
    onBusy(true);
    try {
      const sources = await prepareImages(files);
      setInvalid(sources.length !== files.length);
      if (!sources.length) return;
      const added = sources.map(src => ({ id: crypto.randomUUID(), src }));
      onChange(replace ? photos.map(photo => photo.id === replace.id ? added[0] : photo) : [...photos, ...added]);
      if (!replace) setIndex(photos.length);
    } finally { onBusy(false); }
  };
  return <>
    <button type="button" aria-haspopup="dialog" disabled={loading || busy}
      onClick={() => { if (error) return retry(); setIndex(0); setInvalid(false); dialog.current?.showModal(); }}
      className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-teal-200 bg-teal-50/60 px-3 py-2 text-left text-teal-900 hover:bg-teal-50">
      <Camera size={20} aria-hidden="true" />
      <span className="flex-1 text-sm font-semibold">{loading ? t.loading : error ? t.loadError : photos.length ? t.title : t.add}</span>
      {photos.length > 0 && <span className="flex items-center -space-x-2">
        {photos.slice(0, 3).map(photo => <img key={photo.id} src={photo.src} alt="" className="size-9 rounded-lg border-2 border-white object-cover" />)}
        {photos.length > 3 && <span className="grid size-9 place-items-center rounded-lg border-2 border-white bg-teal-800 text-xs font-semibold text-white">+{photos.length - 3}</span>}
      </span>}
      <ChevronRight size={17} aria-hidden="true" />
    </button>
    <dialog ref={dialog} aria-label={t.title} className="m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl bg-white p-4 text-slate-800 shadow-xl backdrop:bg-black/40">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-base font-semibold">{t.title}</h3>
        <button type="button" aria-label={language === 'it' ? 'Chiudi' : 'Fechar'} onClick={() => dialog.current?.close()} className="grid size-11 place-items-center rounded-full bg-slate-50"><X size={19} /></button>
      </div>
      {active && <div className="mb-3 space-y-2">
        <img src={active.src} alt={`Foto ${photos.indexOf(active) + 1} / ${photos.length}`} className="h-48 w-full rounded-xl bg-slate-50 object-contain" />
        {photos.length > 1 && <div className="flex gap-2 overflow-x-auto py-1">
          {photos.map((photo, i) => <button type="button" key={photo.id} aria-pressed={active.id === photo.id} onClick={() => setIndex(i)} disabled={busy}
            className="shrink-0 rounded-lg border-2 border-transparent p-0.5 aria-pressed:border-teal-700">
            <img src={photo.src} alt={`Foto ${i + 1}`} className="size-11 rounded object-cover" />
          </button>)}
        </div>}
        <div className="flex gap-2 border-b border-slate-100 pb-2 text-sm font-semibold">
          <button type="button" disabled={busy} onClick={() => replacement.current?.click()} className="flex min-h-11 flex-1 items-center justify-center gap-2 text-teal-800"><Replace size={16} />{t.replace}</button>
          <button type="button" disabled={busy} onClick={() => onChange(photos.filter(photo => photo.id !== active.id))} className="flex min-h-11 flex-1 items-center justify-center gap-2 text-red-700"><Trash2 size={16} />{t.remove}</button>
        </div>
      </div>}
      <input hidden ref={replacement} type="file" accept="image/*" onChange={event => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        if (file && active) void pick([file], active);
      }} />
      <PhotoPicker language={language} images={[]} busy={busy} onPick={files => void pick(files)} />
      {invalid && <p role="alert" className="mt-2 text-sm text-red-700">{t.invalid}</p>}
      <button type="button" disabled={busy} onClick={() => dialog.current?.close()} className="mt-3 min-h-11 w-full rounded-xl bg-teal-700 font-semibold text-white">{t.close}</button>
    </dialog>
  </>;
}
