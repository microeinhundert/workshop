import { assert, describe, it } from '@effect/vitest';
import { Duration } from 'effect';

import { heldBudget, loadFactor, REFERENCE_IDLE } from '#tests/helpers/startup-budget.ts';

describe('The startup budget grown by the load of the machine', () => {
  it('holds an idle machine to the plain budget', () => {
    assert.strictEqual(loadFactor([REFERENCE_IDLE, Duration.times(REFERENCE_IDLE, 1.4)]), 1);
  });

  it('never holds a machine faster than idle to less than the plain budget', () => {
    assert.strictEqual(loadFactor([Duration.times(REFERENCE_IDLE, 0.8)]), 1);
  });

  it('reads the load from the fastest reference run, which a stretch of load on a single run does not move', () => {
    const factor = loadFactor([Duration.times(REFERENCE_IDLE, 3), Duration.times(REFERENCE_IDLE, 1.25), Duration.times(REFERENCE_IDLE, 2)]);

    assert.closeTo(factor, 1.25, 1e-9);
  });

  it('grows the budget by the factor and no further', () => {
    const budget = heldBudget(Duration.millis(170), [Duration.times(REFERENCE_IDLE, 1.5)]);

    assert.closeTo(Duration.toMillis(budget), 255, 1e-9);
  });
});
