import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Array, Number } from 'effect';

import { frameIntervals, frameTimeStatistics } from '#src/features/reference/lib/frame-times.ts';

describe('Frame times', () => {
  it('are the intervals between the frames’ timestamps', () => {
    assert.deepStrictEqual(frameIntervals([1000, 1016, 1033, 1050]), [16, 17, 17]);
  });

  it('are none for fewer than two timestamps', () => {
    assert.deepStrictEqual(frameIntervals([1000]), []);
  });

  it('sum up to their count, average, median, nearest-rank percentiles and worst, in any order', () => {
    const intervals = Array.reverse(Array.makeBy(100, Number.increment));

    assertSome(frameTimeStatistics(intervals), {
      averageMs: 50.5,
      frames: 100,
      maxMs: 100,
      p50Ms: 50.5,
      p95Ms: 95,
      p99Ms: 99,
    });
  });

  it('take the one frame as every percentile', () => {
    assertSome(frameTimeStatistics([12.5]), {
      averageMs: 12.5,
      frames: 1,
      maxMs: 12.5,
      p50Ms: 12.5,
      p95Ms: 12.5,
      p99Ms: 12.5,
    });
  });

  it('sum up nothing for no frames', () => {
    assertNone(frameTimeStatistics([]));
  });
});
