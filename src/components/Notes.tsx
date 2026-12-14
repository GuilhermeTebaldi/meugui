import { useRef, useState } from 'react';
import { format } from 'date-fns';
import { ArrowLeft, Check, ChevronRight, FileText, ListChecks, Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import { NoteDocument, NotesData } from '../types';
import { resetChecklist } from '../lib/notes';
import { coneForDay, readConeNote } from '../lib/cones';
import ConeReadings from './ConeReadings';
import ConeDayCard from './ConeDayCard';

const labels = {
  pt: { create: 'Criar', newNote: 'Nova nota', newList: 'Nova lista', back: 'Notas', title: 'Título', text: 'Escreva sua nota…', item: 'Novo item…', add: 'Adicionar item', reset: 'Limpar marcações', remove: 'Excluir', confirm: 'Excluir esta nota?', empty: 'Suas notas ficam aqui.', search: 'Pesquisar notas…', noResults: 'Nenhuma nota encontrada.', untitled: 'Sem título', checklist: 'Lista', saved: 'Salvo neste dispositivo', removeItem: 'Excluir item' },
  it: { create: 'Crea', newNote: 'Nuova nota', newList: 'Nuova lista', back: 'Note', title: 'Titolo', text: 'Scrivi la tua nota…', item: 'Nuova voce…', add: 'Aggiungi voce', reset: 'Azzera spunte', remove: 'Elimina', confirm: 'Eliminare questa nota?', empty: 'Le tue note saranno qui.', search: 'Cerca nelle note…', noResults: 'Nessuna nota trovata.', untitled: 'Senza titolo', checklist: 'Lista', saved: 'Salvato su questo dispositivo', removeItem: 'Elimina voce' },
};

export default function Notes({ data, language, onChange, onViewPhoto, linkedDay, onCloseLinkedDay }: {
  data: NotesData; language: 'pt' | 'it'; onChange: (next: NotesData) => boolean;
  onViewPhoto: (src: string) => void; linkedDay: string | null; onCloseLinkedDay: () => void;
}) {
  const t = labels[language];
  const documents = data.documents ?? [];
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [showCones, setShowCones] = useState(false);
  const draftRef = useRef<HTMLInputElement>(null);
  const note = documents.find(item => item.id === selectedId);
  const draft = note?.pendingItem ?? '';
  const save = (next: NoteDocument[]) => onChange({ ...data, documents: next, updatedAt: Date.now() });
  const update = (patch: Partial<NoteDocument>) => note && save(documents.map(item =>
    item.id === note.id ? { ...item, ...patch, updatedAt: Date.now() } : item));
  const create = (kind: NoteDocument['kind']) => {
    const next: NoteDocument = { id: crypto.randomUUID(), title: '', content: '', kind, items: [], updatedAt: Date.now() };
    if (save([next, ...documents])) setSelectedId(next.id);
  };
  const addItems = () => {
    if (!note || !draft.trim()) return;
    const items = draft.split(/\r?\n/).filter(text => text.trim()).map(text => ({ id: crypto.randomUUID(), text: text.trim(), checked: false }));
    if (update({ items: [...note.items, ...items], pendingItem: '' })) draftRef.current?.focus();
  };
  const title = (item: NoteDocument) => item.title.trim() || item.content.split('\n').find(line => line.trim()) || t.untitled;
  const button = 'min-h-11 px-3 py-2 rounded-xl flex items-center justify-center gap-2 text-sm font-medium';

  const today = format(new Date(), 'yyyy-MM-dd');
  if (showCones || linkedDay) return <ConeReadings data={data} language={language} initialDate={linkedDay ?? today}
    onChange={onChange} onBack={linkedDay ? onCloseLinkedDay : () => setShowCones(false)} />;

  if (note) return (
    <div className="mx-auto max-w-3xl space-y-5" key={note.id}>
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={() => { if (draft.trim()) addItems(); setSelectedId(null); }} className={`${button} text-amber-700`}><ArrowLeft size={20} />{t.back}</button>
        <div className="flex items-center gap-1">
          {note.kind === 'checklist' && <button type="button" disabled={!note.items.some(item => item.checked)} onClick={() => update({ items: resetChecklist(note).items })} className={`${button} text-amber-700 disabled:opacity-40`}><RotateCcw size={17} />{t.reset}</button>}
          <button type="button" aria-label={t.remove} onClick={() => {
            if (window.confirm(t.confirm) && save(documents.filter(item => item.id !== note.id))) setSelectedId(null);
          }} className={`${button} text-neutral-400 hover:text-red-600`}><Trash2 size={18} /></button>
        </div>
      </div>
      <p className="text-center text-xs text-neutral-400">{note.updatedAt ? new Date(note.updatedAt).toLocaleString(language === 'it' ? 'it-IT' : 'pt-BR', { dateStyle: 'medium', timeStyle: 'short' }) : ''}</p>
      <input key={note.id} aria-label={t.title} placeholder={t.title} value={note.title} onChange={event => update({ title: event.target.value })} className="w-full min-w-0 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-base font-semibold outline-none focus:border-amber-400" />
      {note.kind === 'text' ? (
        <textarea aria-label={t.text} placeholder={t.text} value={note.content} onChange={event => update({ content: event.target.value })} className="w-full min-h-[55vh] resize-y bg-transparent text-base leading-8 outline-none" />
      ) : (
        <div className="space-y-1">
          <p className="text-xs text-neutral-400 pb-2">{note.items.filter(item => item.checked).length} / {note.items.length}</p>
          {note.items.map(item => (
            <div key={item.id} className="flex items-start gap-2 border-b border-neutral-100 py-2">
              <button type="button" role="checkbox" aria-checked={item.checked} aria-label={item.text || t.item} onClick={() => update({ items: note.items.map(row => row.id === item.id ? { ...row, checked: !row.checked } : row) })} className="min-h-11 min-w-11 flex items-center justify-center">
                <span className={`w-6 h-6 rounded-full border-2 flex items-center justify-center ${item.checked ? 'border-amber-500 bg-amber-500 text-white' : 'border-neutral-300'}`}>{item.checked && <Check size={16} />}</span>
              </button>
              <textarea rows={1} aria-label={t.checklist} value={item.text} onChange={event => update({ items: note.items.map(row => row.id === item.id ? { ...row, text: event.target.value } : row) })} className={`flex-1 min-w-0 min-h-11 resize-y py-2 text-base leading-7 outline-none ${item.checked ? 'text-neutral-400' : 'text-ink'}`} />
              <button type="button" aria-label={t.removeItem} onClick={() => update({ items: note.items.filter(row => row.id !== item.id) })} className="min-h-11 min-w-11 flex items-center justify-center text-neutral-300 hover:text-red-600"><Trash2 size={16} /></button>
            </div>
          ))}
          <form onSubmit={event => { event.preventDefault(); addItems(); }} className="flex items-center gap-2 pt-3">
            <input ref={draftRef} aria-label={t.item} placeholder={t.item} value={draft} onChange={event => update({ pendingItem: event.target.value })} onPaste={event => {
              const text = event.clipboardData.getData('text');
              if (text.includes('\n')) { event.preventDefault(); update({ pendingItem: draft + text }); }
            }} className="flex-1 min-w-0 min-h-11 border-b border-neutral-200 bg-transparent outline-none" />
            <button type="submit" aria-label={t.add} disabled={!draft.trim()} className={`${button} text-amber-700 disabled:opacity-30`}><Plus size={22} /></button>
          </form>
        </div>
      )}
      <p className="text-xs text-neutral-400">{t.saved}</p>
    </div>
  );

  const filtered = documents.filter(item => !readConeNote(item) && `${item.title}\n${item.content}\n${item.pendingItem ?? ''}\n${item.items.map(row => row.text).join('\n')}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
  const todaysCone = coneForDay(data, today);
  const coneTitle = language === 'it' ? 'Cono di oggi' : 'Cone de hoje';
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <details className="rounded-xl bg-amber-50 text-amber-800">
        <summary className={`${button} cursor-pointer list-none [&::-webkit-details-marker]:hidden justify-start`}><Plus size={19} /><span className="flex-1">{t.create}</span><ChevronRight size={18} /></summary>
        <div className="border-t border-amber-100 px-2 pb-2">
          <button type="button" onClick={() => create('text')} className={`${button} w-full justify-start hover:bg-amber-100`}><FileText size={18} />{t.newNote}</button>
          <button type="button" onClick={() => create('checklist')} className={`${button} w-full justify-start hover:bg-amber-100`}><ListChecks size={18} />{t.newList}</button>
        </div>
      </details>
      {todaysCone ? <ConeDayCard reading={todaysCone} language={language} title={coneTitle} onOpen={() => setShowCones(true)} onView={onViewPhoto} /> :
        <button type="button" onClick={() => setShowCones(true)} className="w-full min-h-11 flex items-center gap-3 rounded-xl bg-teal-50 border border-teal-100 px-3 py-2 text-left font-semibold text-teal-800">
          <span className="flex-1">{coneTitle}</span><ChevronRight size={18} />
        </button>}
      <div className="relative"><Search size={18} className="absolute left-3 top-3 text-neutral-400" /><input aria-label={t.search} placeholder={t.search} value={query} onChange={event => setQuery(event.target.value)} className="w-full rounded-xl bg-neutral-100 py-3 pl-10 pr-3 text-base outline-none focus:ring-2 focus:ring-amber-300" /></div>
      <div className="divide-y divide-neutral-100">
        {filtered.map(item => (
          <button type="button" key={item.id} onClick={() => setSelectedId(item.id)} className="w-full flex items-center gap-3 py-5 text-left">
            {item.kind === 'checklist' ? <ListChecks size={21} className="text-amber-600 shrink-0" /> : <FileText size={21} className="text-amber-600 shrink-0" />}
            <div className="flex-1 min-w-0"><p className="font-semibold truncate">{title(item)}</p><p className="text-sm text-neutral-400 truncate mt-1">{item.kind === 'checklist' ? `${item.items.filter(row => row.checked).length}/${item.items.length} · ${item.items.map(row => row.text).join(', ')}` : item.content || t.text}</p></div>
            <ChevronRight size={18} className="text-neutral-300 shrink-0" />
          </button>
        ))}
      </div>
      {!filtered.length && <p className="py-12 text-center text-neutral-400">{query ? t.noResults : t.empty}</p>}
    </div>
  );
}
