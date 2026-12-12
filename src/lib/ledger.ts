export type Unit = 'hours' | 'money' | 'number';
export type Entry = { id: string; book?: string; date: string; name: string; unit: Unit; amount: number; created: number };
export const prefix = 'agenda_mental_ledger_v1:';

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
  if (unit === 'hours') return Math.floor(amount / 60) + ' h ' + String(amount % 60).padStart(2, '0') + ' min';
  return new Intl.NumberFormat(locale, unit === 'money' ? { style: 'currency', currency: 'EUR' } : {}).format(amount / 100);
}
