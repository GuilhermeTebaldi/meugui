import { useRef } from 'react';
import { Camera, Image as Gallery, X } from 'lucide-react';

const labels = {
  pt: { photo: 'Foto', camera: 'Tirar foto', gallery: 'Galeria', remove: 'Remover foto', cancel: 'Cancelar', busy: 'Preparando foto…' },
  it: { photo: 'Foto', camera: 'Scatta foto', gallery: 'Galleria', remove: 'Rimuovi foto', cancel: 'Annulla', busy: 'Preparazione foto…' },
};

export default function PhotoPicker({ language, images, busy, onPick, onRemove, compact = false }: {
  language: 'pt' | 'it'; images: string[]; busy: boolean; compact?: boolean;
  onPick: (files: File[]) => void; onRemove: (index: number) => void;
}) {
  const t = labels[language];
  const menu = useRef<HTMLDialogElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const choose = (input: HTMLInputElement | null) => {
    menu.current?.close();
    input?.click();
  };
  const read = (input: HTMLInputElement) => {
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (files.length) onPick(files);
  };
  const button = 'flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-slate-100 px-2 text-sm font-semibold text-slate-800';
  const controls = (
    <div className="space-y-3">
      {images.length > 0 && <div className="grid grid-cols-3 auto-rows-20 gap-2 max-h-44 overflow-y-auto">
        {images.map((src, index) => <div key={index} className="relative">
          <img src={src} alt={t.photo + ' ' + (index + 1)} className="h-full w-full rounded-xl object-cover" />
          <button type="button" disabled={busy} aria-label={t.remove + ' ' + (index + 1)} onClick={() => onRemove(index)}
            className="absolute top-0 right-0 size-10 flex items-center justify-center"><X size={25} className="rounded-full bg-black/65 p-1 text-white" /></button>
        </div>)}
      </div>}
      <div className="flex gap-2">
        <button type="button" disabled={busy} className={button} onClick={() => choose(camera.current)}><Camera size={18}/>{t.camera}</button>
        <button type="button" disabled={busy} className={button} onClick={() => choose(gallery.current)}><Gallery size={18}/>{t.gallery}</button>
      </div>
      {busy && <p role="status" className="text-sm text-slate-500">{t.busy}</p>}
    </div>
  );
  return <>
    <input hidden ref={camera} type="file" accept="image/*" capture="environment" onChange={e => read(e.currentTarget)} />
    <input hidden ref={gallery} multiple type="file" accept="image/*" onChange={e => read(e.currentTarget)} />
    {compact ? <>
      <button type="button" aria-label={busy ? t.busy : t.photo} aria-haspopup="dialog" disabled={busy}
        onClick={() => menu.current?.showModal()} className="flex size-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100">
        {busy ? <span className="size-5 rounded-full border-2 border-teal-700 border-t-transparent animate-spin" /> :
          images.length ? <span className="relative"><img src={images[0]} alt="" className="size-9 object-cover rounded-lg" /><span className="absolute -right-1 -bottom-1 rounded-full bg-teal-800 px-1.5 text-xs text-white">{images.length}</span></span> : <Camera size={21}/>}
      </button>
      <dialog ref={menu} aria-label={t.photo} className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl p-4 shadow-xl backdrop:bg-black/35">
        <h3 className="mb-4 font-semibold text-lg">{t.photo}</h3>
        {controls}
        <button type="button" onClick={() => menu.current?.close()} className="mt-3 w-full min-h-11 text-sm font-semibold text-slate-600">{t.cancel}</button>
      </dialog>
    </> : controls}
  </>;
}
