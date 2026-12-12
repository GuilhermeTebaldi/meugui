import { test } from 'node:test';
import assert from 'node:assert/strict';
import { editEntry, entryAmount, finishPunch, formatAmount, intervalMinutes, prefix, readEntries,
  readPunch, startPunch, workInterval, type Entry } from '../src/lib/ledger';

class MemoryStorage implements Storage {
  private data = new Map<string, string>();
  get length() { return this.data.size; }
  key(index: number) { return [...this.data.keys()][index] ?? null; }
  getItem(key: string) { return this.data.get(key) ?? null; }
  setItem(key: string, value: string) { this.data.set(key, value); }
  removeItem(key: string) { this.data.delete(key); }
  clear() { this.data.clear(); }
}

test('a saved punch stays open across reads and becomes one ordinary entry on its start day', () => {
  const storage = new MemoryStorage();
  const start = new Date(2026, 11, 12, 23, 55).getTime();
  const running = startPunch(storage, 'Lavoro', 'Lavoro', start);
  assert.deepEqual(readPunch(storage), running);
  assert.deepEqual(startPunch(storage, 'Outra', 'Outra', start + 12000), running);
  assert.deepEqual(readEntries(storage), []);
  const entry = finishPunch(storage, running.id, start + 600500)!;
  assert.equal(entry.date, '2026-12-12');
  assert.equal(entryAmount(entry), 10);
  assert.equal(readEntries(storage).length, 1);
  assert.equal(readPunch(storage), null);
  assert.equal(finishPunch(storage, running.id, start + 1200000), null);
  storage.removeItem(prefix + entry.id);
  assert.equal(readPunch(storage), null);
  const next = startPunch(storage, 'Lavoro', 'Lavoro', start + 1200000);
  assert.equal(finishPunch(storage, running.id, start + 1200001), null);
  assert.equal(readPunch(storage)?.id, next.id);
});

test('a failed finish can be retried without losing any time or inserting a second entry', t => {
  const storage = new MemoryStorage();
  const running = startPunch(storage, 'A', 'A', Date.now());
  const full = t.mock.method(storage, 'setItem', () => { throw new Error('quota'); });
  assert.throws(() => finishPunch(storage, running.id, running.startedAt + 45200), /quota/);
  assert.deepEqual(readPunch(storage), running);
  full.mock.restore();
  assert.throws(() => finishPunch(storage, running.id, running.startedAt - 1000), RangeError);
  const entry = finishPunch(storage, running.id, running.startedAt + 45200)!;
  assert.equal(formatAmount(entryAmount(entry), 'hours', 'it'), '45 s');
  assert.equal(formatAmount(entryAmount(entry) * 2, 'hours', 'pt'), '0 h 01 min 30 s');
  assert.equal(readEntries(storage).length, 1);
});

test('manual hours handle midnight, daylight saving and invalid or incomplete times', () => {
  assert.equal(intervalMinutes(workInterval('2026-12-12', '22:15', '02:30')!), 255);
  assert.equal(workInterval('2026-12-12', '', '14:00'), null);
  assert.equal(workInterval('2026-12-12', '09:70', '14:00'), null);
  assert.equal(workInterval('2026-12-12', '14:00', '14:00'), null);
  const dst = workInterval('2026-03-29', '01:30', '04:30')!;
  assert.equal(dst.endedAt - dst.startedAt, new Date(2026, 2, 29, 4, 30).getTime() - new Date(2026, 2, 29, 1, 30).getTime());
  assert.equal(intervalMinutes(workInterval('2026-12-12', '09:00', '10:00', '2026-12-14')!), 2940);
});

test('corrections update the original row, including older values, and reject stale edits', () => {
  const storage = new MemoryStorage();
  const old: Entry = { id: 'legacy', name: 'Horas', unit: 'hours', amount: 120, date: '2026-12-12', created: 1 };
  storage.setItem(prefix + old.id, JSON.stringify(old));
  const interval = workInterval(old.date, '08:00', '11:30')!;
  assert.equal(editEntry(storage, old, 210, interval), true);
  const [updated] = readEntries(storage);
  assert.equal(updated.id, old.id);
  assert.equal(entryAmount(updated), 210);
  assert.equal(editEntry(storage, old, 42), false);
  assert.equal(editEntry(storage, updated, 60), true);
  assert.equal(readEntries(storage)[0].interval, undefined);
  storage.removeItem(prefix + old.id);
  assert.equal(editEntry(storage, updated, 99), false);
});
