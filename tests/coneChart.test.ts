import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chartGroups } from '../src/lib/coneChart';

const rows = ['2026-01-06','2026-01-02','2025-12-30'].map((date,i) => ({ date, values: [i*100,400,1000] }));
test('partial months keep actual dates and measured zeros only', () => {
  const days = chartGroups(rows,'month','2026-01-02');
  assert.deepEqual(days.map(d => d.key), ['2026-01-02','2026-01-06']);
  assert.equal(days[1].values[0], 0);
  assert.equal(chartGroups(rows,'day','2026-01-02').length,1);
  assert.equal(chartGroups(rows,'month','2026-03-02').length,0);
});
test('Monday weeks can span two years', () => {
  assert.deepEqual(chartGroups(rows,'week','2026-01-02').map(d => d.date), ['2025-12-30','2026-01-02']);
});
test('monthly means include zeros and exclude unmeasured dates', () => {
  const year = chartGroups(rows,'year','2026-01-06');
  assert.equal(year.length,1);
  assert.equal(year[0].count,2);
  assert.deepEqual(year[0].values,[50,400,1000]);
});
