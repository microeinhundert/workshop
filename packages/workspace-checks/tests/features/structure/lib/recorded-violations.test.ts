import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';

import { compareWithRecord, comparisonReport, recordOf } from '#src/features/structure/lib/recorded-violations.ts';
import type { Violation } from '#src/features/structure/model/violation.ts';

/**
 * Three violations of two checks, out of order.
 */
const VIOLATIONS: readonly Violation[] = [
  { check: 'name', message: 'b', subject: 'packages/b' },
  { check: 'mention', message: 'a', subject: 'README.md names atlas' },
  { check: 'name', message: 'a', subject: 'packages/a' },
];

describe('recorded violations', () => {
  it('records the subjects of each check, sorted, under the checks sorted by name', () => {
    assert.deepStrictEqual(recordOf(VIOLATIONS), {
      mention: ['README.md names atlas'],
      name: ['packages/a', 'packages/b'],
    });
  });

  it('accepts the violations it recorded', () => {
    assert.deepStrictEqual(compareWithRecord(VIOLATIONS, recordOf(VIOLATIONS)), {
      stale: [],
      unrecorded: [],
    });
  });

  it('fails a violation the record lacks and names a recorded one that no longer occurs', () => {
    const comparison = compareWithRecord(VIOLATIONS, {
      mention: ['README.md names atlas'],
      name: ['packages/a', 'packages/gone'],
    });

    assert.deepStrictEqual(comparison, {
      stale: ['name: packages/gone'],
      unrecorded: [{ check: 'name', message: 'b', subject: 'packages/b' }],
    });
  });

  it('reports every new violation and every stale subject on a line of its own, however many there are', () => {
    const report = comparisonReport({
      stale: ['name: packages/gone', 'mention: GONE.md names atlas'],
      unrecorded: VIOLATIONS,
    });

    assert.strictEqual(
      report,
      unindent`
        new violations: fix them where the message says
          name: b
          mention: a
          name: a
        recorded violations that no longer occur: run \`npm run record\` in packages/workspace-checks and commit the shorter record
          name: packages/gone
          mention: GONE.md names atlas
      `,
    );
  });

  it('leaves out the part of the report that has nothing to say', () => {
    assert.strictEqual(
      comparisonReport({
        stale: ['name: packages/gone'],
        unrecorded: [],
      }),
      'recorded violations that no longer occur: run `npm run record` in packages/workspace-checks and commit the shorter record\n  name: packages/gone',
    );
  });
});
