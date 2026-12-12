import { addDays, format, isValid, parseISO } from 'date-fns';

export type Unit = 'hours' | 'money' | 'number';
export type WorkInterval = { startedAt: number; endedAt: number };
export type Entry = { id: string; book?: string; date: string; name: string; unit: Unit; amount: number; created: number; interval?: WorkInterval };
export type Punch = { id: string; book: string; name: string; date: string; startedAt: number; status: 'running' };
export const prefix = 'agenda_mental_ledger_v1:';
export const punchKey = 'agenda_mental_ledger_punch';

export const settingsKey = 'agenda_mental_ledger_settings';
export const namePrefix = 'agenda_mental_ledger_name:';
export function bookName(storage: Storage, book: string) {
  return storage.getItem(namePrefix + book.toLowerCase()) || book;
}

export function readEntries(storage: Storage): Entry[] {
  const entries: Entry[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key?.startsWith(prefix)) continue;
    const entry: Entry = JSON.parse(storage.getItem(key)!);
    if (entry && typeof entry.name === 'string' && typeof entry.date === 'string'
      && Number.isSafeInteger(entry.amount) && ['hours', 'money', 'number'].includes(entry.unit)) {
      const book = entry.book || entry.name;
      entries.push({ ...entry, book, name: bookName(storage, book) });
    }
  }
  return entries.sort((a, b) => b.created - a.created);
}

// Store hours as minutes, and monetary or numeric values as hundredths.
export function parseAmount(input: string, unit: Unit): number | null {
  const value = input.trim().replace(',', '.');
  const clock = unit === 'hours' && /^(\d{1,8}):([0-5]\d)$/.exec(value);
  if (clock) return Number(clock[1]) * 60 + Number(clock[2]);
  if (!/^-?\d{1,8}(\.\d{1,2})?$/.test(value) || (unit === 'hours' && value.startsWith('-'))) return null;
  return Math.round(Number(value) * (unit === 'hours' ? 60 : 100));
}

export function formatAmount(amount: number, unit: Unit, locale: string) {
  if (unit === 'hours') {
    const seconds = Math.round(amount * 60);
    const remainder = seconds % 60;
    if (remainder && seconds < 60) return seconds + ' s';
    const minutes = Math.floor(seconds / 60);
    return Math.floor(minutes / 60) + ' h ' + String(minutes % 60).padStart(2, '0') + ' min' + (remainder ? ' ' + remainder + ' s' : '');
  }
  return new Intl.NumberFormat(locale, unit === 'money' ? { style: 'currency', currency: 'EUR' } : {}).format(amount / 100);
}

export function intervalMinutes({ startedAt, endedAt }: WorkInterval): number {
  return Math.floor((endedAt - startedAt) / 1000) / 60;
}

export function entryAmount(entry: Entry): number {
  return entry.unit === 'hours' && entry.interval ? intervalMinutes(entry.interval) : entry.amount;
}

export function workInterval(day: string, from: string, to: string, lastDay?: string, original?: WorkInterval): WorkInterval | null {
  const clock = /^([01]\d|2[0-3]):[0-5]\d$/;
  const date = parseISO(day);
  if (!isValid(date) || !clock.test(from) || !clock.test(to)) return null;
  const endDay = lastDay || (to < from ? format(addDays(date, 1), 'yyyy-MM-dd') : day);
  const stampFormat = "yyyy-MM-dd'T'HH:mm";
  if (original && format(original.startedAt, stampFormat) === day + 'T' + from
    && format(original.endedAt, stampFormat) === endDay + 'T' + to) return original;
  const start = original && format(original.startedAt, stampFormat) === day + 'T' + from
    ? new Date(Math.floor(original.startedAt / 60000) * 60000) : parseISO(day + 'T' + from);
  const end = original && format(original.endedAt, stampFormat) === endDay + 'T' + to
    ? new Date(Math.floor(original.endedAt / 60000) * 60000) : parseISO(endDay + 'T' + to);
  // A local time can be skipped when the clocks move forward.
  if (!isValid(start) || !isValid(end) || format(start, 'HH:mm') !== from || format(end, 'HH:mm') !== to || end <= start) return null;
  return { startedAt: start.getTime(), endedAt: end.getTime() };
}

export function readPunch(storage: Storage): Punch | null {
  const id = storage.getItem(punchKey);
  if (!id) return null;
  const record = JSON.parse(storage.getItem(prefix + id) || 'null');
  return record?.id === id && record.status === 'running' && Number.isFinite(record.startedAt) ? record : null;
}

// The pointer locates the shift. Completing it replaces that same record in one write.
export function startPunch(storage: Storage, book: string, name: string, now: number): Punch {
  const existing = readPunch(storage);
  if (existing) return existing;
  const punch: Punch = { id: 'punch-' + crypto.randomUUID(), status: 'running', book, name, date: format(now, 'yyyy-MM-dd'), startedAt: now };
  storage.setItem(punchKey, punch.id);
  storage.setItem(prefix + punch.id, JSON.stringify(punch));
  return punch;
}

export function finishPunch(storage: Storage, id: string, now: number): Entry | null {
  const punch = readPunch(storage);
  if (!punch || punch.id !== id) return null;
  if (now < punch.startedAt) throw new RangeError('End precedes start');
  const interval = { startedAt: punch.startedAt, endedAt: now };
  const entry: Entry = { id, book: punch.book, name: punch.name, date: punch.date, unit: 'hours',
    amount: Math.floor(intervalMinutes(interval)), created: now, interval };
  storage.setItem(prefix + id, JSON.stringify(entry));
  return entry;
}

export function editEntry(storage: Storage, previous: Entry, amount: number, interval?: WorkInterval): boolean {
  const key = prefix + previous.id;
  const current: Entry | null = JSON.parse(storage.getItem(key) || 'null');
  if (!current || current.id !== previous.id || current.amount !== previous.amount || current.unit !== previous.unit || current.date !== previous.date
    || current.interval?.startedAt !== previous.interval?.startedAt
    || current.interval?.endedAt !== previous.interval?.endedAt) return false;
  storage.setItem(key, JSON.stringify({ ...current, amount, interval }));
  return true;
}
