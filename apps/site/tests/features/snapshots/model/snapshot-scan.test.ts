import { assert, describe, it } from '@effect/vitest';
import { ProviderRateLimited } from '@studio/image-search/shared/model/snapshot-failures.ts';
import { ProviderStatusSchema, type SnapshotScan } from '@studio/image-search/shared/model/snapshot-page.ts';
import { Option } from 'effect';

import { coverageOf } from '#src/features/snapshots/model/snapshot-scan.ts';

/**
 * The scan of a page that judged 50 candidates in four requests, ran out of its budget and dropped most by their
 * capture date.
 */
const BUDGETED_SCAN: SnapshotScan = {
  candidates: 50,
  dropped: {
    aspect: 0,
    authenticity: 2,
    camera: 0,
    'capture-date': 30,
    licence: 5,
    location: 4,
    orientation: 0,
    resolution: 0,
    setting: 0,
    unreadable: 0,
  },
  isBudgetSpent: true,
  providers: [
    {
      provider: 'commons',
      status: ProviderStatusSchema.cases.Ok.make({}),
    },
  ],
  requests: 4,
  stalled: false,
};

/**
 * The scan of the last page, which the provider's results ended.
 */
const LAST_SCAN: SnapshotScan = {
  candidates: 10,
  dropped: {
    aspect: 0,
    authenticity: 0,
    camera: 0,
    'capture-date': 6,
    licence: 0,
    location: 0,
    orientation: 0,
    resolution: 1,
    setting: 0,
    unreadable: 0,
  },
  isBudgetSpent: false,
  providers: [
    {
      provider: 'commons',
      status: ProviderStatusSchema.cases.Ok.make({}),
    },
    {
      provider: 'openverse',
      status: ProviderStatusSchema.cases.Failed.make({
        message: 'Openverse asked to slow down; try again shortly',
        reason: ProviderRateLimited.make({
          retryAfter: 30,
        }),
      }),
    },
  ],
  requests: 1,
  stalled: false,
};

describe('Snapshot scan', () => {
  it('sums the scans of the loaded pages, the rules that dropped most first', () => {
    const coverage = coverageOf([
      {
        scan: BUDGETED_SCAN,
      },
      {
        scan: LAST_SCAN,
      },
    ]);

    assert.deepStrictEqual(coverage, {
      candidates: 60,
      drops: [
        {
          count: 36,
          reason: 'capture date unknown, unclear or outside the last five years',
        },
        {
          count: 5,
          reason: 'licence not allowed, unknown or conflicting',
        },
        {
          count: 4,
          reason: 'location unknown, only inferred, or not in the country or place',
        },
        {
          count: 2,
          reason: 'AI-generated, stylized, heavily processed or not declared straight out of camera',
        },
        {
          count: 1,
          reason: 'original too small or of unknown size',
        },
      ],
      isBudgetSpent: true,
      isStalled: false,
      issues: [
        {
          message: 'Openverse asked to slow down; try again shortly',
          provider: 'openverse',
          retryAfter: Option.some(30),
        },
      ],
      providers: ['commons', 'openverse'],
      requests: 5,
    });
  });

  it('reads the failures and the providers of the last page only, so a provider that recovered is no longer reported', () => {
    const coverage = coverageOf([
      {
        scan: LAST_SCAN,
      },
      {
        scan: BUDGETED_SCAN,
      },
    ]);

    assert.deepStrictEqual([coverage.issues, coverage.providers], [[], ['commons']]);
  });

  it('names no provider before any page has loaded', () => {
    assert.deepStrictEqual([coverageOf([]).issues, coverageOf([]).providers], [[], []]);
  });
});
