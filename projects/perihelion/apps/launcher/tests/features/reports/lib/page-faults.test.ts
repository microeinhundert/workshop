import { assert, describe, it } from '@effect/vitest';
import { Array, MutableRef, String } from 'effect';

import { pageFaultReporter } from '#src/features/reports/lib/page-faults.ts';
import { MESSAGE_LENGTH, MOST_PAGE_FAULTS, type PageFault, STACK_LENGTH } from '#src/features/reports/model/page-fault.ts';

/**
 * A reporter, and what it has sent.
 */
const recordedReporter = () => {
  const sent = MutableRef.make<readonly PageFault[]>([]);

  return {
    report: pageFaultReporter((fault) => {
      MutableRef.update(sent, Array.append(fault));
    }),
    sent: () => {
      return MutableRef.get(sent);
    },
  };
};

/**
 * An error with this message and stack, or without any stack.
 */
const errorOf = (message: string, stack?: string) => {
  return Object.defineProperty(new Error(message), 'stack', {
    value: stack,
  });
};

describe('pageFaultReporter', () => {
  it('sends an error with its name, message and stack, once however many tell of it', () => {
    const { report, sent } = recordedReporter();
    const error = new TypeError('no such lamp');

    report(error);
    report(error);

    assert.lengthOf(sent(), 1);
    assert.propertyVal(sent()[0], 'message', 'no such lamp');
    assert.propertyVal(sent()[0], 'name', 'TypeError');
    assert.include(sent()[0]?.stack, 'page-faults.test.ts');
  });

  it('cuts what is longer than the main program takes', () => {
    const { report, sent } = recordedReporter();

    report(errorOf(String.repeat('a', MESSAGE_LENGTH * 2), String.repeat('b', STACK_LENGTH * 2)));

    assert.deepStrictEqual(sent(), [
      {
        message: String.repeat('a', MESSAGE_LENGTH),
        name: 'Error',
        stack: String.repeat('b', STACK_LENGTH),
      },
    ]);
  });

  it('sends what was thrown and is no error as its text', () => {
    const { report, sent } = recordedReporter();

    report('no such lamp');

    assert.deepStrictEqual(sent(), [
      {
        message: 'no such lamp',
        name: 'Error',
        stack: '',
      },
    ]);
  });

  it('leaves out what the main program has reported itself', () => {
    const { report, sent } = recordedReporter();

    report({
      data: null,
      internal: false,
      status: 500,
      statusText: '',
    });
    report(errorOf('Unexpected Server Error'));

    assert.lengthOf(sent(), 0);
  });

  it('stops at a number of errors', () => {
    const { report, sent } = recordedReporter();

    Array.forEach(Array.range(0, MOST_PAGE_FAULTS), (count) => {
      report(new Error(`lamp ${count} burst`));
    });

    assert.lengthOf(sent(), MOST_PAGE_FAULTS);
  });
});
