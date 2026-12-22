import { assert, describe, it } from '@effect/vitest';
import { Function, MutableRef, Option } from 'effect';

import { isSpent, limitReached, makeMeter, spend, unboundedMeter } from '#src/features/syntax/model/work-meter.ts';

describe('A meter', () => {
  it('lets work go on up to its bound, and none after it, naming the bound and what was being done', () => {
    const meter = makeMeter({
      isTimeUp: Function.constFalse,
      work: 100,
    });

    assert.isTrue(spend(meter, 100, 'parsing'));
    assert.deepStrictEqual(limitReached(meter), Option.none());
    assert.isFalse(spend(meter, 1, 'walking'));
    assert.isFalse(spend(meter, 0, 'judging'));
    assert.isTrue(isSpent(meter));
    assert.deepStrictEqual(
      limitReached(meter),
      Option.some({
        bound: 'work',
        during: 'walking',
      }),
    );
  });

  it('asks for the time as work is done, and lets none go on once it is up, though it is given time again', () => {
    const late = MutableRef.make(false);

    const meter = makeMeter({
      isTimeUp: () => {
        return MutableRef.get(late);
      },
      work: 100_000_000,
    });

    assert.isTrue(spend(meter, 1_000_000, 'parsing'));
    MutableRef.set(late, true);
    assert.isFalse(spend(meter, 1_000_000, 'walking'));
    MutableRef.set(late, false);
    assert.isFalse(spend(meter, 1, 'judging'));
    assert.deepStrictEqual(
      limitReached(meter),
      Option.some({
        bound: 'deadline',
        during: 'walking',
      }),
    );
  });

  it('lets any work go on without bounds', () => {
    const meter = unboundedMeter();

    assert.isTrue(spend(meter, Number.MAX_SAFE_INTEGER, 'walking'));
    assert.isFalse(isSpent(meter));
  });
});
