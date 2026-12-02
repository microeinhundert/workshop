import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { CaptureDateEvidence } from '#src/shared/model/capture-date.ts';
import { type FilterRule, rankSnapshots } from '#src/shared/model/eligibility.ts';
import { DEFAULT_SNAPSHOT_FILTERS, type SnapshotFilters } from '#src/shared/model/snapshot-filters.ts';
import type { Snapshot } from '#src/shared/model/snapshot.ts';
import { droppedBy } from '#tests/helpers/judging.ts';
import { snapshotWith } from '#tests/helpers/snapshots.ts';

/**
 * A snapshot with an original of this size.
 */
const sized = (width: number, height: number) => {
  return snapshotWith(1, {
    original: {
      height,
      mediaType: 'image/jpeg',
      width,
    },
  });
};

/**
 * A snapshot with this authenticity status.
 */
const withStatus = (status: Snapshot['authenticity']['status']) => {
  return snapshotWith(1, {
    authenticity: {
      reasons: [],
      status,
    },
  });
};

describe('Snapshot eligibility', () => {
  it('passes a snapshot that meets every rule', () => {
    assert.strictEqual(droppedBy(snapshotWith(1), DEFAULT_SNAPSHOT_FILTERS), 'none');
  });

  it('drops a snapshot whose capture date is outside the window', () => {
    const old = snapshotWith(1, {
      captureDate: CaptureDateEvidence.cases.Known.make({
        date: '2019-01-01',
        precision: 'day',
        source: 'camera',
      }),
    });

    assert.strictEqual(droppedBy(old, DEFAULT_SNAPSHOT_FILTERS), 'capture-date');
  });

  it('names the first rule that drops it: the capture date before the licence', () => {
    const both = snapshotWith(1, {
      captureDate: CaptureDateEvidence.cases.Unknown.make({}),
      licence: {
        kind: 'unknown',
      },
    });

    assert.strictEqual(droppedBy(both, DEFAULT_SNAPSHOT_FILTERS), 'capture-date');
  });

  it.each<{
    readonly kind: Snapshot['licence']['kind'];
    readonly licenceMode: SnapshotFilters['licenceMode'];
    readonly rule: 'none' | FilterRule;
  }>([
    {
      kind: 'cc-by-nc',
      licenceMode: 'commercial',
      rule: 'licence',
    },
    {
      kind: 'cc-by-nc',
      licenceMode: 'noncommercial',
      rule: 'none',
    },
    {
      kind: 'cc-by-nd',
      licenceMode: 'noncommercial',
      rule: 'licence',
    },
    {
      kind: 'unknown',
      licenceMode: 'noncommercial',
      rule: 'licence',
    },
  ])('judges a $kind licence in $licenceMode mode: $rule', ({ kind, licenceMode, rule }) => {
    assert.strictEqual(
      droppedBy(
        snapshotWith(1, {
          licence: {
            kind,
          },
        }),
        {
          ...DEFAULT_SNAPSHOT_FILTERS,
          licenceMode,
        },
      ),
      rule,
    );
  });

  it.each<{
    readonly height: number;
    readonly minMegapixels: number;
    readonly rule: 'none' | FilterRule;
    readonly width: number;
  }>([
    {
      height: 3000,
      minMegapixels: 6,
      rule: 'none',
      width: 4000,
    },
    {
      height: 3000,
      minMegapixels: 12,
      rule: 'none',
      width: 4000,
    },
    {
      height: 3000,
      minMegapixels: 12.1,
      rule: 'resolution',
      width: 4000,
    },
  ])('judges a $width by $height original against $minMegapixels megapixels: $rule', ({ height, minMegapixels, rule, width }) => {
    assert.strictEqual(
      droppedBy(sized(width, height), {
        ...DEFAULT_SNAPSHOT_FILTERS,
        minMegapixels,
      }),
      rule,
    );
  });

  it('asks for no size unless the filter sets one', () => {
    assert.strictEqual(droppedBy(sized(10, 10), DEFAULT_SNAPSHOT_FILTERS), 'none');
  });

  it('reads the resolution from the original, never the preview', () => {
    const small = snapshotWith(1, {
      original: {
        height: 1000,
        mediaType: 'image/jpeg',
        width: 1000,
      },
      thumbnail: {
        height: 6000,
        url: 'https://upload.wikimedia.org/1.jpg',
        width: 6000,
      },
    });

    assert.strictEqual(
      droppedBy(small, {
        ...DEFAULT_SNAPSHOT_FILTERS,
        minMegapixels: 6,
      }),
      'resolution',
    );
  });

  it('ranks the edited snapshots after the others and keeps the provider order otherwise', () => {
    const ranked = rankSnapshots([withStatus('edited'), snapshotWith(2), withStatus('edited'), withStatus('unknown')]);

    assert.deepStrictEqual(
      Array.map(ranked, (snapshot) => {
        return snapshot.authenticity.status;
      }),
      ['no-guarantee', 'unknown', 'edited', 'edited'],
    );
  });
});
