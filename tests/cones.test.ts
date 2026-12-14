import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coneForDay, readConeNote, saveConeNote } from '../src/lib/cones';
import { exportConePhotos, removeUnusedConePhotos, restoreNotePhotos } from '../src/lib/conePhotos';
import { putConePhotos, storage } from '../src/lib/storage';
import { parseNotes } from '../src/lib/notes';
import type { NotesData } from '../src/types';

const initial: NotesData = { content: 'legacy', updatedAt: 1, documents: [{ id: 'existing', title: 'Original', kind: 'text', content: 'Keep', items: [], updatedAt: 1 }] };

test('saves three readings as one daily note without changing old notes', () => {
  const data = saveConeNote(initial, '2026-12-10', [650, 400, 550], 'pt', 2);
  assert.deepEqual(readConeNote(data.documents![0]), { date: '2026-12-10', values: [650, 400, 550] });
  assert.deepEqual(data.documents![1], initial.documents![0]);
  assert.equal(initial.documents!.length, 1);
  assert.deepEqual(parseNotes(JSON.parse(JSON.stringify(data))), data);
});

test('updates the same date, preserves distinct days, supports Italian and zero', () => {
  const first = saveConeNote(initial, '2026-12-10', [650, 400, 550], 'pt');
  const second = saveConeNote(first, '2026-12-11', [0, 1000, 500], 'it');
  const third = saveConeNote(second, '2026-12-10', [600, 400, 550], 'it');
  assert.equal(third.documents!.length, 3);
  assert.deepEqual(readConeNote(third.documents![0])?.values, [0, 1000, 500]);
  assert.deepEqual(readConeNote(third.documents![1])?.values, [600, 400, 550]);
  assert.throws(() => saveConeNote(initial, '2026-12-10', [1001, 0, 1], 'pt'));
  assert.throws(() => saveConeNote(initial, '2026-12-10', [1, 2], 'pt'));
});

test('photos follow the measurement date through value edits, replacement and removal', () => {
  const day = '2026-12-14', other = '2026-12-13';
  const first = saveConeNote(initial, day, [1, 2, 3], 'it', 2, ['a', 'b']);
  const second = saveConeNote(first, other, [4, 5, 6], 'pt', 3, ['c']);
  const edited = saveConeNote(second, day, [8, 2, 3], 'pt');
  assert.deepEqual(coneForDay(edited, day)?.photoIds, ['a', 'b']);
  const replaced = saveConeNote(edited, day, [8, 2, 3], 'pt', 5, ['a', 'd']);
  const removed = saveConeNote(replaced, day, [8, 2, 3], 'pt', 6, []);
  assert.equal(coneForDay(removed, day)?.photoIds, undefined);
  assert.deepEqual(coneForDay(removed, other)?.photoIds, ['c']);
  assert.deepEqual(coneForDay(first, day)?.photoIds, ['a', 'b']);
  assert.deepEqual(removed.documents?.find(note => note.id === 'existing'), initial.documents![0]);
  assert.throws(() => parseNotes({ ...first, documents: [{ ...first.documents![0], conePhotoIds: ['a', 'a'] }] }));
});

test('photo backups restore the same images in order and reject missing files before changing the collection', async () => {
  const values = new Map<string, string>();
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  } });
  try {
    const sources = ['data:image/jpeg;base64,/9j/2Q==', 'data:image/jpeg;base64,/9j/4AAQ'];
    const ids = ['a', 'b'];
    await putConePhotos(ids.map((id, i) => ({ id, src: sources[i] })));
    const data = saveConeNote(initial, '2026-12-14', [5, 6, 7], 'pt', 2, ids);
    storage.saveNotes(data);
    const backup = await exportConePhotos(data);
    assert.deepEqual(backup, { a: sources[0], b: sources[1] });
    await assert.rejects(restoreNotePhotos(data, { a: backup.a }));
    assert.deepEqual(storage.getNotes(), data);
    const restored = await restoreNotePhotos(parseNotes(JSON.parse(JSON.stringify(data))), backup);
    storage.saveNotes(restored);
    await removeUnusedConePhotos(ids);
    const restoredSources = await exportConePhotos(storage.getNotes());
    const restoredIds = coneForDay(restored, '2026-12-14')!.photoIds!;
    assert.deepEqual(restoredIds.map(id => restoredSources[id]), sources);
    assert.notEqual(restoredIds[0], ids[0]);
    assert.equal(values.has('cone-photo:a'), false);
    assert.equal(await restoreNotePhotos(initial, undefined), initial);
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});
