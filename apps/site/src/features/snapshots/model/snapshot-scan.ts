import type { FilterRule } from '@studio/image-search/shared/model/eligibility.ts';
import type { SnapshotPage, SnapshotScan } from '@studio/image-search/shared/model/snapshot-page.ts';
import { Array, Function, Number, Order, pipe, Record, Result } from 'effect';

/**
 * Why each rule dropped a candidate, as the gallery explains it.
 */
const DROP_REASONS: { readonly [Key in FilterRule]: string } = {
  aspect: 'another aspect ratio',
  authenticity: 'AI-generated, stylized, heavily processed or not declared straight out of camera',
  camera: 'another or an unknown camera',
  'capture-date': 'capture date unknown, unclear or outside the last five years',
  licence: 'licence not allowed, unknown or conflicting',
  location: 'location unknown, only inferred, or not in the country or place',
  orientation: 'another orientation',
  resolution: 'original too small or of unknown size',
  setting: 'another setting, or none that the categories evidence',
  unreadable: 'not an image, without a usable size or without an allowed preview',
};

/**
 * How many candidates one rule dropped, and why it dropped them.
 */
export interface SnapshotDrop {
  readonly count: number;
  readonly reason: string;
}

/**
 * What the gallery's search has scanned so far, over every page it loaded: how many candidates it judged, in how many
 * requests, whether it stopped at its request budget, and what each rule dropped.
 */
export interface SnapshotCoverage {
  readonly candidates: number;
  readonly drops: readonly SnapshotDrop[];
  readonly isBudgetSpent: boolean;
  readonly requests: number;
}

/**
 * The order of drops: the rule that dropped most first.
 */
const BY_COUNT_DESCENDING = Order.mapInput(Order.flip(Order.Number), (drop: SnapshotDrop) => {
  return drop.count;
});

/**
 * Whether a rule dropped any candidate.
 */
const isAnyDropped = (drop: SnapshotDrop) => {
  return drop.count > 0;
};

/**
 * What the scans' rules dropped together: each rule that dropped any candidate, with how many, most first.
 */
const dropsOf = (scans: readonly SnapshotScan[]) => {
  return pipe(
    Record.toEntries(DROP_REASONS),
    Array.filterMap(([rule, reason]) => {
      const drop: SnapshotDrop = {
        count: Number.sumAll(
          Array.map(scans, (scan) => {
            return scan.dropped[rule];
          }),
        ),
        reason,
      };

      return Result.liftPredicate(drop, isAnyDropped, Function.constVoid);
    }),
    Array.sort(BY_COUNT_DESCENDING),
  );
};

/**
 * A count of the scans, summed.
 */
const totalOf = (scans: readonly SnapshotScan[], count: (scan: SnapshotScan) => number) => {
  return Number.sumAll(Array.map(scans, count));
};

/**
 * The scans of the loaded pages, summed: how many candidates were judged in how many requests, whether the budget ended
 * any page's scan, and what each rule dropped.
 */
export const coverageOf = (pages: readonly Pick<SnapshotPage, 'scan'>[]): SnapshotCoverage => {
  const scans = Array.map(pages, (page) => {
    return page.scan;
  });

  return {
    candidates: totalOf(scans, (scan) => {
      return scan.candidates;
    }),
    drops: dropsOf(scans),
    isBudgetSpent: Array.some(scans, (scan) => {
      return scan.isBudgetSpent;
    }),
    requests: totalOf(scans, (scan) => {
      return scan.requests;
    }),
  };
};
