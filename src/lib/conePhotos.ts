import type { NotesData } from '../types';
import { getConePhoto, isConePhotoSource, putConePhotos, removeConePhotos, storage } from './storage';

export const referencedPhotos = (notes: NotesData) => new Set(notes.documents?.flatMap(note => note.conePhotoIds ?? []));

export async function removeUnusedConePhotos(candidates: string[]) {
  if (!candidates.length) return;
  const used = referencedPhotos(storage.getNotes());
  await removeConePhotos(candidates.filter(id => !used.has(id)));
}

export async function exportConePhotos(notes: NotesData) {
  const photos = await Promise.all([...referencedPhotos(notes)].map(getConePhoto));
  return Object.fromEntries(photos.map(photo => [photo.id, photo.src]));
}

export async function restoreNotePhotos(notes: NotesData, sources: unknown): Promise<NotesData> {
  const ids = [...referencedPhotos(notes)];
  if (!ids.length) return notes;
  const replacements = new Map<string, string>();
  const photos = ids.map(old => {
    const src = sources && typeof sources === 'object' && Object.hasOwn(sources, old) ? sources[old] : null;
    if (!isConePhotoSource(src)) throw new Error('Missing backup photo');
    const id = crypto.randomUUID();
    replacements.set(old, id);
    return { id, src };
  });
  await putConePhotos(photos);
  return { ...notes, documents: notes.documents?.map(note => note.conePhotoIds?.length
    ? { ...note, conePhotoIds: note.conePhotoIds.map(id => replacements.get(id)!) } : note) };
}
