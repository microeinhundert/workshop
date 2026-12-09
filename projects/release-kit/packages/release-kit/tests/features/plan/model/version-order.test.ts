import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { VersionOrder } from '#src/features/plan/model/version-order.ts';

/**
 * A row of the table: two versions and how the first compares with the second.
 */
interface OrderRow {
  readonly first: string;
  readonly order: -1 | 0 | 1;
  readonly second: string;
  readonly title: string;
}

describe('Version order', () => {
  it.effect.each<OrderRow>([
    {
      first: '1.2.0',
      order: -1,
      second: '1.3.0',
      title: 'compares minor versions as numbers',
    },
    {
      first: '1.10.0',
      order: 1,
      second: '1.9.0',
      title: 'compares 10 after 9, not as text',
    },
    {
      first: '1.3.0-next.0',
      order: -1,
      second: '1.3.0',
      title: 'puts a prerelease before its release',
    },
    {
      first: '1.3.0-next.10',
      order: 1,
      second: '1.3.0-next.2',
      title: 'compares numeric prerelease identifiers as numbers',
    },
    {
      first: '1.3.0-alpha.1',
      order: -1,
      second: '1.3.0-beta.0',
      title: 'compares alphanumeric prerelease identifiers as text',
    },
    {
      first: '1.3.0-next',
      order: -1,
      second: '1.3.0-next.0',
      title: 'puts a prefix of identifiers first',
    },
    {
      first: '1.3.0-1',
      order: -1,
      second: '1.3.0-a',
      title: 'puts a numeric identifier before an alphanumeric one',
    },
    {
      first: '1.3.0+build.1',
      order: 0,
      second: '1.3.0',
      title: 'leaves build metadata out',
    },
  ])('$title', ({ first, order, second }) => {
    return Effect.sync(() => {
      assert.strictEqual(VersionOrder(first, second), order);
    });
  });
});
