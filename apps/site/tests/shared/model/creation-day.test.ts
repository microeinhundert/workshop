import { assert, describe, it } from '@effect/vitest';
import { DateTime } from 'effect';

import { creationDay } from '#src/shared/model/creation-day.ts';

describe('Creation day', () => {
  it('reads the day, the short month and the year in UTC, whatever the time of day', () => {
    assert.deepStrictEqual([creationDay(DateTime.makeUnsafe('2026-11-18T00:00:00Z')), creationDay(DateTime.makeUnsafe('2026-11-18T23:59:59Z'))], ['Nov 18, 2026', 'Nov 18, 2026']);
  });
});
