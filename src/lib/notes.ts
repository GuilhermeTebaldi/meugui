import { NoteDocument, NotesData } from '../types';

export const migrateNotes = (notes: NotesData): NotesData => ({
  ...notes,
  documents: notes.documents ?? (notes.content.length ? [{
    id: 'legacy-notes', title: '', kind: 'text', content: notes.content,
    items: [], updatedAt: notes.updatedAt ?? 0,
  }] : []),
});

export const parseNotes = (value: unknown): NotesData => {
  const record = typeof value === 'string' ? { content: value } : value;
  if (!record || typeof record !== 'object') return migrateNotes({ content: '', updatedAt: null });
  const notes = record as NotesData;
  const content = typeof notes.content === 'string' ? notes.content : '';
  const updatedAt = typeof notes.updatedAt === 'number' && Number.isFinite(notes.updatedAt) ? notes.updatedAt : null;
  if (notes.documents !== undefined) {
    if (!Array.isArray(notes.documents)) throw new Error('Invalid notes');
    const ids = new Set<string>();
    for (const note of notes.documents) {
      if (!note || typeof note.id !== 'string' || ids.has(note.id) ||
          typeof note.title !== 'string' || typeof note.content !== 'string' ||
          !['text', 'checklist'].includes(note.kind) || !Number.isFinite(note.updatedAt) ||
          !Array.isArray(note.items) || (note.pendingItem !== undefined && typeof note.pendingItem !== 'string')) throw new Error('Invalid note');
      if (note.conePhotoIds !== undefined && (!Array.isArray(note.conePhotoIds) ||
          note.conePhotoIds.some(id => typeof id !== 'string' || !id) ||
          new Set(note.conePhotoIds).size !== note.conePhotoIds.length)) throw new Error('Invalid cone photos');
      ids.add(note.id);
      const itemIds = new Set<string>();
      for (const item of note.items) {
        if (!item || typeof item.id !== 'string' || itemIds.has(item.id) ||
            typeof item.text !== 'string' || typeof item.checked !== 'boolean') throw new Error('Invalid checklist');
        itemIds.add(item.id);
      }
    }
  }
  return migrateNotes({ content, updatedAt, ...(notes.documents !== undefined ? { documents: notes.documents } : {}) });
};

export const resetChecklist = (note: NoteDocument): NoteDocument => ({
  ...note, items: note.items.map(item => ({ ...item, checked: false })),
});
