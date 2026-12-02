import { assert, describe, it } from '@effect/vitest';

import type { FilterRule } from '#src/shared/model/eligibility.ts';
import { DEFAULT_SNAPSHOT_FILTERS, type SnapshotFilters } from '#src/shared/model/snapshot-filters.ts';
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

describe('Snapshot eligibility by shape', () => {
  it.each<{
    readonly height: number;
    readonly orientation: SnapshotFilters['orientation'];
    readonly rule: 'none' | FilterRule;
    readonly width: number;
  }>([
    {
      height: 3000,
      orientation: 'landscape',
      rule: 'none',
      width: 4000,
    },
    {
      height: 3000,
      orientation: 'portrait',
      rule: 'orientation',
      width: 4000,
    },
    {
      height: 4000,
      orientation: 'portrait',
      rule: 'none',
      width: 3000,
    },
    {
      height: 4000,
      orientation: 'landscape',
      rule: 'orientation',
      width: 3000,
    },
    {
      height: 3000,
      orientation: 'square',
      rule: 'none',
      width: 3100,
    },
    {
      height: 3000,
      orientation: 'square',
      rule: 'orientation',
      width: 3200,
    },
    {
      height: 3000,
      orientation: 'landscape',
      rule: 'orientation',
      width: 3100,
    },
    {
      height: 3100,
      orientation: 'portrait',
      rule: 'orientation',
      width: 3000,
    },
    {
      height: 3000,
      orientation: 'any',
      rule: 'none',
      width: 4000,
    },
  ])('judges a $width by $height original against the $orientation orientation: $rule', ({ height, orientation, rule, width }) => {
    assert.strictEqual(
      droppedBy(sized(width, height), {
        ...DEFAULT_SNAPSHOT_FILTERS,
        orientation,
      }),
      rule,
    );
  });

  it.each<{
    readonly aspect: SnapshotFilters['aspect'];
    readonly height: number;
    readonly rule: 'none' | FilterRule;
    readonly width: number;
  }>([
    {
      aspect: '3:2',
      height: 2000,
      rule: 'none',
      width: 3000,
    },
    {
      aspect: '3:2',
      height: 3000,
      rule: 'none',
      width: 2000,
    },
    {
      aspect: '3:2',
      height: 3000,
      rule: 'aspect',
      width: 4000,
    },
    {
      aspect: '4:3',
      height: 3000,
      rule: 'none',
      width: 4000,
    },
    {
      aspect: '16:9',
      height: 1080,
      rule: 'none',
      width: 1920,
    },
    {
      aspect: '16:9',
      height: 1200,
      rule: 'aspect',
      width: 1920,
    },
    {
      aspect: '1:1',
      height: 1000,
      rule: 'none',
      width: 1020,
    },
    {
      aspect: '1:1',
      height: 1000,
      rule: 'aspect',
      width: 1050,
    },
    {
      aspect: 'any',
      height: 1000,
      rule: 'none',
      width: 1050,
    },
  ])('judges a $width by $height original against the $aspect aspect: $rule', ({ aspect, height, rule, width }) => {
    assert.strictEqual(
      droppedBy(sized(width, height), {
        ...DEFAULT_SNAPSHOT_FILTERS,
        aspect,
      }),
      rule,
    );
  });
});
