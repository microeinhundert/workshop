import { assert, describe, it } from '@effect/vitest';
import { Duration } from 'effect';

import { roughElapsed } from '#src/features/lint-runs/lib/rough-elapsed.ts';

describe('Rough elapsed time', () => {
  it('rounds the time a package took to a tenth of a second', () => {
    assert.strictEqual(roughElapsed(Duration.nanos(36_312_422_504n)), '36s 300ms');
  });

  it('reads a time below the step as zero', () => {
    assert.strictEqual(roughElapsed(Duration.millis(40)), '0');
  });
});
