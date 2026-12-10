import { addDays, format, isValid, parseISO } from 'date-fns';
import type { AgendaItem } from '../types';
import { checkItemVisibility } from './agendaDay';

// Search real entries and recorded completions, plus the currently visible
// occurrence of a recurrence, without generating an unlimited daily history.
export function getSearchReferenceDates(item: AgendaItem, selectedDate: Date): Date[] {
  if (!item.scheduledDate) return [];
  const original = parseISO(item.scheduledDate);
  if (!isValid(original)) return [];

  const dates = new Map<string, Date>();
  const addVisible = (date: Date) => {
    if (isValid(date) && checkItemVisibility(item, date)) dates.set(format(date, 'yyyy-MM-dd'), date);
  };
  addVisible(original);
  for (const date of item.completedDates ?? []) addVisible(parseISO(date));
  if (item.recurrence !== 'none') {
    addVisible(selectedDate);
    // A recurring entry can start on a non-working day or an excluded date.
    // Keep it searchable using its first actual occurrence in that case.
    if (!dates.size && !checkItemVisibility(item, original)) {
      const limit = 62 * ((item.exceptionDates?.length ?? 0) + 1);
      for (let offset = 1; offset <= limit && !dates.size; offset++) addVisible(addDays(original, offset));
    }
  }
  return [...dates.values()];
}
