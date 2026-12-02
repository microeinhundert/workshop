import { assert, describe, it } from '@effect/vitest';

import type { FilterRule } from '#src/shared/model/eligibility.ts';
import { DEFAULT_SNAPSHOT_FILTERS, type SnapshotFilters } from '#src/shared/model/snapshot-filters.ts';
import type { Snapshot } from '#src/shared/model/snapshot.ts';
import { droppedBy } from '#tests/helpers/judging.ts';
import { snapshotWith } from '#tests/helpers/snapshots.ts';

/**
 * A snapshot taken with a Canon EOS R6 that the file says is a device of this kind.
 */
const takenWith = (kind: Snapshot['camera']['kind']) => {
  return snapshotWith(1, {
    camera: {
      kind,
      make: 'Canon',
      model: 'EOS R6',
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

describe('Snapshot eligibility by source', () => {
  it.each<{
    readonly camera: SnapshotFilters['camera'];
    readonly kind: Snapshot['camera']['kind'];
    readonly rule: 'none' | FilterRule;
  }>([
    {
      camera: 'camera',
      kind: 'camera',
      rule: 'none',
    },
    {
      camera: 'phone',
      kind: 'camera',
      rule: 'camera',
    },
    {
      camera: 'phone',
      kind: 'phone',
      rule: 'none',
    },
    {
      camera: 'camera',
      kind: 'phone',
      rule: 'camera',
    },
    {
      camera: 'camera',
      kind: 'unknown',
      rule: 'camera',
    },
    {
      camera: 'phone',
      kind: 'unknown',
      rule: 'camera',
    },
    {
      camera: 'any',
      kind: 'unknown',
      rule: 'none',
    },
  ])('judges a $kind device against the $camera filter: $rule', ({ camera, kind, rule }) => {
    assert.strictEqual(
      droppedBy(takenWith(kind), {
        ...DEFAULT_SNAPSHOT_FILTERS,
        camera,
      }),
      rule,
    );
  });

  it.each<{
    readonly cameraModel: string;
    readonly rule: 'none' | FilterRule;
  }>([
    {
      cameraModel: 'canon eos',
      rule: 'none',
    },
    {
      cameraModel: 'EOS r6',
      rule: 'none',
    },
    {
      cameraModel: 'nikon',
      rule: 'camera',
    },
  ])('judges the make and model of a Canon EOS R6 against the words $cameraModel: $rule', ({ cameraModel, rule }) => {
    assert.strictEqual(
      droppedBy(takenWith('camera'), {
        ...DEFAULT_SNAPSHOT_FILTERS,
        cameraModel,
      }),
      rule,
    );
  });

  it('fails the model words when the file names no device', () => {
    const unnamed = snapshotWith(1, {
      camera: {
        kind: 'unknown',
      },
    });

    assert.strictEqual(
      droppedBy(unnamed, {
        ...DEFAULT_SNAPSHOT_FILTERS,
        cameraModel: 'r6',
      }),
      'camera',
    );
  });

  it.each<{
    readonly authenticity: SnapshotFilters['authenticity'];
    readonly rule: 'none' | FilterRule;
    readonly status: Snapshot['authenticity']['status'];
  }>([
    {
      authenticity: 'reviewable',
      rule: 'authenticity',
      status: 'ai-generated',
    },
    {
      authenticity: 'reviewable',
      rule: 'authenticity',
      status: 'stylized',
    },
    {
      authenticity: 'reviewable',
      rule: 'authenticity',
      status: 'heavily-processed',
    },
    {
      authenticity: 'sooc-declared',
      rule: 'authenticity',
      status: 'ai-generated',
    },
    {
      authenticity: 'reviewable',
      rule: 'none',
      status: 'edited',
    },
    {
      authenticity: 'reviewable',
      rule: 'none',
      status: 'unknown',
    },
    {
      authenticity: 'reviewable',
      rule: 'none',
      status: 'no-guarantee',
    },
    {
      authenticity: 'reviewable',
      rule: 'none',
      status: 'creator-declared-sooc',
    },
    {
      authenticity: 'sooc-declared',
      rule: 'none',
      status: 'creator-declared-sooc',
    },
    {
      authenticity: 'sooc-declared',
      rule: 'authenticity',
      status: 'no-guarantee',
    },
    {
      authenticity: 'sooc-declared',
      rule: 'authenticity',
      status: 'edited',
    },
    {
      authenticity: 'sooc-declared',
      rule: 'authenticity',
      status: 'unknown',
    },
  ])('judges a $status snapshot under the $authenticity filter: $rule', ({ authenticity, rule, status }) => {
    assert.strictEqual(
      droppedBy(withStatus(status), {
        ...DEFAULT_SNAPSHOT_FILTERS,
        authenticity,
      }),
      rule,
    );
  });
});
