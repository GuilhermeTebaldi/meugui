import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readConeNote, saveConeNote } from '../src/lib/cones';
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
