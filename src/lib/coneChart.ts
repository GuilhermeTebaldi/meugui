import { format, parseISO, startOfWeek } from 'date-fns';
import type { readConeNote } from './cones';

type Reading = NonNullable<ReturnType<typeof readConeNote>>;
export type Scope = 'day' | 'week' | 'month' | 'year';

export function periodKey(date: string, scope: Scope) {
  if (scope === 'week') return format(startOfWeek(parseISO(date), { weekStartsOn: 1 }), 'yyyy-MM-dd');
  return date.slice(0, scope === 'year' ? 4 : scope === 'month' ? 7 : 10);
}

export function chartGroups(history: Reading[], scope: Scope, anchor: string) {
  const period = periodKey(anchor, scope);
  const groups = new Map<string, Reading[]>();
  for (const record of history) {
    if (periodKey(record.date, scope) !== period) continue;
    const key = scope === 'year' ? record.date.slice(0, 7) : record.date;
    const rows = groups.get(key) ?? [];
    rows.push(record);
    groups.set(key, rows);
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b)).map(([key, rows]) => ({
    key, count: rows.length, date: rows[0].date,
    values: rows[0].values.map((_, i) => rows.reduce((sum, row) => sum + row.values[i], 0) / rows.length),
  }));
}
