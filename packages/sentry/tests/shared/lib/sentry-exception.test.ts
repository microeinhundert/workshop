import { assert, describe, it } from '@effect/vitest';
import { Array, Cause, Option, pipe, String } from 'effect';

import type { SentryException } from '#src/shared/lib/sentry-event.ts';
import { exceptionChainOf, exceptionsOfCause } from '#src/shared/lib/sentry-exception.ts';
import { InvalidSentryDsn } from '#src/shared/lib/sentry-failures.ts';

/**
 * A tagged failure, reported by its tag.
 */
const taggedFailure = () => {
  return InvalidSentryDsn.make({
    message: 'The Sentry DSN names no project.',
  });
};

/**
 * The mechanism every exception of these tests is reported through.
 */
const MECHANISM = {
  handled: false,
  type: 'effect',
};

/**
 * The type and the text of each exception, without its frames.
 */
const namesOf = (exceptions: readonly SentryException[]) => {
  return Array.map(exceptions, (exception) => {
    return {
      type: exception.type,
      value: exception.value,
    };
  });
};

/**
 * The last exception of a chain, the one the error itself is reported as.
 */
const lastOf = (exceptions: Option.Option<readonly SentryException[]>) => {
  return pipe(exceptions, Option.flatMap(Array.last), Option.getOrThrow);
};

/**
 * Whether the exception of an error made here has a frame of this file.
 */
const hasOwnFrame = (error: Error) => {
  return pipe(
    exceptionChainOf(error, MECHANISM),
    Array.head,
    Option.flatMapNullishOr(({ stacktrace }) => {
      return stacktrace;
    }),
    Option.exists(({ frames }) => {
      return Array.some(frames, ({ filename = '' }) => {
        return pipe(filename, String.endsWith('sentry-exception.test.ts'));
      });
    }),
  );
};

describe('Sentry exception', () => {
  describe('exceptionChainOf', () => {
    it('names an Error by its name and message, with its stack frames and the mechanism', () => {
      const exception = pipe(exceptionChainOf(new TypeError('x is undefined'), MECHANISM), Array.head, Option.getOrThrow);

      const frame = pipe(
        Option.fromUndefinedOr(exception.stacktrace),
        Option.flatMap(({ frames }) => {
          return Array.findFirst(frames, ({ filename }) => {
            return Option.exists(Option.fromUndefinedOr(filename), String.endsWith('sentry-exception.test.ts'));
          });
        }),
        Option.getOrThrow,
      );

      assert.strictEqual(exception.type, 'TypeError');
      assert.strictEqual(exception.value, 'x is undefined');
      assert.deepStrictEqual(exception.mechanism, MECHANISM);
      assert.isTrue(frame.inApp);
    });

    it('names a tagged failure by its tag', () => {
      const exception = pipe(exceptionChainOf(taggedFailure(), MECHANISM), Array.head, Option.getOrThrow);

      assert.strictEqual(exception.type, 'InvalidSentryDsn');
    });

    it('names a value that is no Error as an Error with the value as its text', () => {
      assert.deepStrictEqual(exceptionChainOf('boom', MECHANISM), [
        {
          mechanism: MECHANISM,
          type: 'Error',
          value: 'boom',
        },
      ]);
    });

    it('names a value that refuses to be looked at, and links one, instead of throwing in its turn', () => {
      const { proxy, revoke } = Proxy.revocable({}, {});

      revoke();

      const error = new RangeError('too far', {
        cause: proxy,
      });

      assert.deepStrictEqual(namesOf(exceptionChainOf(error, MECHANISM)), [
        {
          type: 'Error',
          value: '[inspection threw]',
        },
        {
          type: 'RangeError',
          value: 'too far',
        },
      ]);
    });

    it('names an error that throws for whoever reads its message as a value without one', () => {
      const wordless: unknown = Object.create(Error.prototype, {
        message: {
          get: () => {
            return Option.getOrThrow(Option.none<string>());
          },
        },
      });

      assert.deepStrictEqual(namesOf(exceptionChainOf(wordless, MECHANISM)), [
        {
          type: 'Error',
          value: '[toString threw]',
        },
      ]);
    });

    it('sends the frames of an error that does not tell its message or gives no text for one', () => {
      const { stack } = new TypeError('x is undefined');

      const wordless = Object.defineProperties(new TypeError('x is undefined'), {
        message: {
          get: () => {
            return Option.getOrThrow(Option.none<string>());
          },
        },
        // Written already: the test runner's formatter of a stack reads the message as the stack is first asked for.
        stack: {
          value: stack,
        },
      });

      const numbered = Object.defineProperty(new TypeError('x is undefined'), 'message', {
        value: 7,
      });

      assert.deepStrictEqual(Array.map([wordless, numbered], hasOwnFrame), [true, true]);
    });

    it('links the causes of an error, the oldest first and the mechanism on the error itself', () => {
      const error = new Error('outer', {
        cause: new RangeError('too far'),
      });

      const exceptions = exceptionChainOf(error, MECHANISM);

      assert.deepStrictEqual(namesOf(exceptions), [
        {
          type: 'RangeError',
          value: 'too far',
        },
        {
          type: 'Error',
          value: 'outer',
        },
      ]);
      assert.deepStrictEqual(
        Array.map(exceptions, ({ mechanism }) => {
          return mechanism;
        }),
        [undefined, MECHANISM],
      );
    });

    it('follows at most five causes', () => {
      const deepest = Array.reduce(Array.range(1, 7), new Error('level 0'), (cause, index) => {
        return new Error(`level ${index}`, {
          cause,
        });
      });

      assert.strictEqual(exceptionChainOf(deepest, MECHANISM).length, 6);
    });
  });

  describe('exceptionsOfCause', () => {
    it('reports the first failure of a cause', () => {
      const exceptions = exceptionsOfCause(Cause.combine(Cause.fail(taggedFailure()), Cause.die(new Error('later'))), MECHANISM);

      assert.strictEqual(lastOf(exceptions).type, 'InvalidSentryDsn');
    });

    it('reports the first defect of a cause without a failure', () => {
      const exceptions = exceptionsOfCause(Cause.die(new TypeError('broken')), MECHANISM);

      assert.strictEqual(lastOf(exceptions).type, 'TypeError');
    });

    it('reports nothing for a cause that holds only interruptions', () => {
      assert.isTrue(Option.isNone(exceptionsOfCause(Cause.interrupt(1), MECHANISM)));
    });
  });
});
