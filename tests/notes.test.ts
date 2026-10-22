import { test } from 'node:test';
import assert from 'node:assert/strict';
import { migrateNotes, parseNotes, resetChecklist } from '../src/lib/notes';
import { storage } from '../src/lib/storage';
import type { NoteDocument } from '../src/types';

const original = '\nFerramentas 🛠️\n  Não apagar espaços\n';
const list: NoteDocument = { id: 'tools', title: 'Ferramentas', kind: 'checklist', content: '', updatedAt: 123, items: [
  { id: 'hammer', text: 'Martelo', checked: true }, { id: 'gloves', text: 'Luvas', checked: false },
] };

test('legacy text migrates without losing whitespace, emojis or timestamp, only once', () => {
  const data = migrateNotes({ content: original, updatedAt: 123 });
  assert.equal(data.documents?.length, 1);
  assert.equal(data.documents?.[0].content, original);
  assert.equal(data.documents?.[0].updatedAt, 123);
  assert.deepEqual(migrateNotes(data), data);
  assert.equal(migrateNotes({ content: '   ', updatedAt: null }).documents?.[0].content, '   ');
});

test('clearing checks preserves names, order and source data', () => {
  const reset = resetChecklist(list);
  assert.deepEqual(reset.items.map(item => [item.id, item.text, item.checked]), [['hammer', 'Martelo', false], ['gloves', 'Luvas', false]]);
  assert.equal(reset.title, 'Ferramentas');
  assert.equal(list.items[0].checked, true);
});

test('backup round trip retains text notes, titles and checklists; accepts old backups', () => {
  const data = migrateNotes({ content: original, updatedAt: 123 });
  data.documents!.push(list);
  assert.deepEqual(parseNotes(JSON.parse(JSON.stringify(data))), data);
  assert.equal(parseNotes(original).documents?.[0].content, original);
  assert.deepEqual(parseNotes({ content: original, documents: [] }).documents, []);
  assert.throws(() => parseNotes({ documents: [{ ...list, items: [{ text: 'broken' }] }] }));
  assert.throws(() => parseNotes({ documents: [list, list] }));
});

test('saving and reopening a migrated collection keeps original storage intact', () => {
  const values = new Map([['agenda_mental_notes', original], ['agenda_mental_notes_updated_at', '123']]);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  } });
  const data = storage.getNotes();
  data.documents!.push(list);
  storage.saveNotes(data);
  assert.deepEqual(storage.getNotes(), data);
  assert.equal(values.get('agenda_mental_notes'), original);
  assert.equal(values.get('agenda_mental_notes_updated_at'), '123');
  data.documents = [];
  storage.saveNotes(data);
  assert.deepEqual(storage.getNotes().documents, []);
  values.set('agenda_mental_notes_collection_v1', '{broken');
  assert.throws(() => storage.getNotes());
  assert.equal(values.get('agenda_mental_notes'), original);
});
