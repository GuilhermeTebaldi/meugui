import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coneReport } from '../src/lib/coneShare';

for (const language of ['pt', 'it'] as const) {
  test('cone share separates measurement and local sharing time in ' + language, () => {
    const report = coneReport(language, '2026-10-02', ['0','650','1000'], new Date(2026,11,11,7,4));
    assert.ok(report.measurement.endsWith('02/10/2026'));
    assert.ok(report.shared.endsWith('11/12/2026 · 07:04'));
    assert.ok(report.text.includes((language === 'it' ? 'Aeratore' : 'Aerador') + ' 1: 0 mL/L'));
    assert.deepEqual(report.tanks.map(tank => tank.value), ['0','650','1000']);
  });
}
