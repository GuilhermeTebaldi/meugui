import type { NoteDocument, NotesData } from '../types';

const PREFIX = 'cone-reading:';
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const validReading = (value: number) => Number.isInteger(value) && value >= 0 && value <= 1000;

export function readConeNote(note: NoteDocument) {
  const date = note.id.slice(PREFIX.length);
  if (!note.id.startsWith(PREFIX) || !DATE_PATTERN.test(date) || note.kind !== 'text') return null;
  const lines = note.content.split('\n');
  if (lines.length !== 3) return null;
  const values = lines.map((line, index) => {
    const match = line.match(new RegExp(`^(?:Aerador|Aeratore) ${index + 1}: (\\d+) mL/L$`));
    return match ? Number(match[1]) : NaN;
  });
  return values.every(validReading) ? { date, values, ...(note.conePhotoIds?.length ? { photoIds: note.conePhotoIds } : {}) } : null;
}

export type ConeReading = NonNullable<ReturnType<typeof readConeNote>>;

export function coneForDay(data: NotesData, date: string) {
  const note = data.documents?.find(item => item.id === PREFIX + date);
  return note ? readConeNote(note) : null;
}

export function saveConeNote(data: NotesData, date: string, values: number[], language: 'pt' | 'it', now = Date.now(), photoIds?: string[]): NotesData {
  if (!DATE_PATTERN.test(date) || values.length !== 3 || !values.every(validReading)) throw new Error('Invalid cone reading');
  const id = PREFIX + date;
  const documents = data.documents ?? [];
  const existing = documents.find(note => note.id === id);
  if (existing && !readConeNote(existing)) throw new Error('Conflicting note');
  const label = language === 'it' ? 'Aeratore' : 'Aerador';
  const dateLabel = date.split('-').reverse().join('/');
  const photos = photoIds ?? existing?.conePhotoIds;
  const note: NoteDocument = {
    id, kind: 'text', items: [], updatedAt: now,
    ...(photos?.length ? { conePhotoIds: photos } : {}),
    title: `${language === 'it' ? 'Cono' : 'Cone'} · ${dateLabel}`,
    content: values.map((value, index) => `${label} ${index + 1}: ${value} mL/L`).join('\n'),
  };
  return {
    ...data, updatedAt: now,
    documents: existing ? documents.map(item => item.id === id ? note : item) : [note, ...documents],
  };
}
