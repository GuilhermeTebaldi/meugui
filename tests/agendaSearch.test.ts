import { test } from 'node:test';
import assert from 'node:assert/strict';
import { format, parseISO } from 'date-fns';
import { getSearchReferenceDates } from '../src/lib/agendaSearch';
import type { AgendaItem } from '../src/types';

const base: AgendaItem = { id: 'one', text: 'Limpeza da bomba', category: 'Trabalho', timestamp: 1, scheduledDate: '2026-11-18', recurrence: 'none', completedDates: [] };
const keys = (item: AgendaItem, selected = '2026-12-10') =>
  getSearchReferenceDates(item, parseISO(selected)).map(date => format(date, 'yyyy-MM-dd')).sort();

test('past and future single entries are searchable regardless of selected day', () => {
  assert.deepEqual(keys(base), ['2026-11-18']);
  assert.deepEqual(keys({ ...base, scheduledDate: '2027-01-03' }), ['2027-01-03']);
});

test('recurrences include recorded historical completions and the selected occurrence without duplicates', () => {
  assert.deepEqual(keys({ ...base, recurrence: 'daily', completedDates: ['2026-11-18', '2026-11-19'], exceptionDates: ['2026-11-19'] }),
    ['2026-11-18', '2026-12-10']);
  assert.deepEqual(keys({ ...base, recurrence: 'daily', completedDates: ['2026-11-20'] }), ['2026-11-18', '2026-11-20', '2026-12-10']);
});

test('excluded or invalid standalone entries do not generate broken calendar links', () => {
  assert.deepEqual(keys({ ...base, exceptionDates: ['2026-11-18'] }), []);
  assert.deepEqual(keys({ ...base, scheduledDate: 'invalid' }), []);
});

test('recurrences that begin on a non-working day remain searchable', () => {
  assert.deepEqual(keys({ ...base, recurrence: 'workdays', scheduledDate: '2026-12-06' }, '2026-12-06'), ['2026-12-07']);
});
