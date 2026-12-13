import { assert, describe, it } from '@effect/vitest';
import { Cause, ErrorReporter } from 'effect';

import { makeUnseenFailures } from '#src/app/ui/widget-unseen-failures.ts';

/**
 * A failure its code marks as expected, which no error reporter receives.
 */
const EXPECTED_FAILURE = {
  [ErrorReporter.ignore]: true,
};

describe('Widget unseen failures', () => {
  it('picks out the error of each failure and the defect of each death', () => {
    const failure = new TypeError('first');
    const defect = new RangeError('second');

    const unseen = makeUnseenFailures()(Cause.combine(Cause.fail(failure), Cause.die(defect)));

    assert.deepStrictEqual(unseen, [failure, defect]);
  });

  it('leaves out interruptions', () => {
    const defect = new RangeError('second');

    const unseen = makeUnseenFailures()(Cause.combine(Cause.interrupt(), Cause.die(defect)));

    assert.deepStrictEqual(unseen, [defect]);
  });

  it('leaves out a failure marked to be ignored', () => {
    const defect = new RangeError('second');

    const unseen = makeUnseenFailures()(Cause.combine(Cause.fail(EXPECTED_FAILURE), Cause.die(defect)));

    assert.deepStrictEqual(unseen, [defect]);
  });

  it('picks out an object once', () => {
    const defect = new RangeError('second');
    const later = new RangeError('third');
    const unseenFailures = makeUnseenFailures();

    unseenFailures(Cause.die(defect));

    assert.deepStrictEqual(unseenFailures(Cause.combine(Cause.die(defect), Cause.die(later))), [later]);
  });

  it('picks out a value that is not an object each time', () => {
    const unseenFailures = makeUnseenFailures();

    unseenFailures(Cause.fail('boom'));

    assert.deepStrictEqual(unseenFailures(Cause.fail('boom')), ['boom']);
  });
});
