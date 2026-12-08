import { assert, describe, it } from '@effect/vitest';
import { DateTime, Option } from 'effect';

import { creationDay, localDay, localMoment } from '#src/shared/model/creation-day.ts';
import { NEW_YORK, TOKYO } from '#tests/helpers/viewer-zone.ts';

describe('Creation day', () => {
  it('reads the day, the short month and the year in UTC, whatever the time of day', () => {
    assert.deepStrictEqual([creationDay(DateTime.makeUnsafe('2026-11-18T00:00:00Z')), creationDay(DateTime.makeUnsafe('2026-11-18T23:59:59Z'))], ['Nov 18, 2026', 'Nov 18, 2026']);
  });

  it('reads the day in the viewer’s zone once it is known, so an evening in the Americas stays on its own day', () => {
    const evening = DateTime.makeUnsafe('2026-12-08T02:31:00Z');

    assert.deepStrictEqual([localDay(evening, Option.some(NEW_YORK)), localDay(evening, Option.some(TOKYO)), localDay(evening, Option.none())], ['Dec 7, 2026', 'Dec 8, 2026', 'Dec 8, 2026']);
  });

  it('reads the moment with its time of day and the name of the zone it is told in', () => {
    const evening = DateTime.makeUnsafe('2026-12-08T02:31:00Z');

    assert.deepStrictEqual([localMoment(evening, Option.some(NEW_YORK)), localMoment(evening, Option.none())], ['Dec 7, 2026, 9:31 PM EST', 'Dec 8, 2026, 2:31 AM UTC']);
  });
});
