import { thrownError, thrownText } from '@microeinhundert/effect-kit';
import { Array, Cause, Function, Option, pipe, Predicate, Result, String, Struct, Tuple } from 'effect';

import type { SentryException, SentryMechanism } from '#src/shared/lib/sentry-event.ts';
import { stackFramesOf } from '#src/shared/lib/sentry-stack-frames.ts';

/**
 * The most causes an exception follows from the error itself.
 */
const MAX_LINKED_CAUSES = 5;

/**
 * What a reported value holds under a name; none where it holds nothing there, and where a look at it throws: a
 * program may fail or die with any value, a revoked proxy too, and a report that threw in its turn would be lost.
 */
const heldUnder = (cause: unknown, name: string): Option.Option<unknown> => {
  const read = Option.liftThrowable(() => {
    return pipe(cause, Option.liftPredicate(Predicate.hasProperty(name)), Option.map(Struct.get(name)));
  });

  return pipe(read(), Option.flatten, Option.filter(Predicate.isNotUndefined));
};

/**
 * The tag of a tagged failure, when it has a non-empty one.
 */
const tagOf = (cause: unknown): Option.Option<string> => {
  return pipe(heldUnder(cause, '_tag'), Option.filter(String.isString), Option.filter(String.isNonEmpty));
};

/**
 * The name of an error, when it is an error with a non-empty name.
 */
const nameOf = (cause: unknown): Option.Option<string> => {
  return pipe(
    thrownError(cause),
    Option.map(({ name }) => {
      return name;
    }),
    Option.filter(String.isNonEmpty),
  );
};

/**
 * The type Sentry groups an error by: its tag, else its name.
 */
const typeOf = (cause: unknown) => {
  return pipe(
    tagOf(cause),
    Option.orElse(() => {
      return nameOf(cause);
    }),
    Option.getOrElse(Function.constant('Error')),
  );
};

/**
 * The text of an error: its message, or the value itself when it is no error.
 */
const valueOf = (cause: unknown): Option.Option<string> => {
  return Option.match(thrownError(cause), {
    onNone: () => {
      return Option.some(thrownText(cause));
    },
    onSome: ({ message }) => {
      return Option.liftPredicate(message, String.isNonEmpty);
    },
  });
};

/**
 * The stack frames of a reported value, nothing for one without a stack or a stack without a frame. An error that does
 * not tell its name or its message still has its stack, so neither is asked for.
 */
const stacktraceOf = (cause: unknown) => {
  return pipe(
    heldUnder(cause, 'stack'),
    Option.filter(String.isString),
    Option.map(stackFramesOf),
    Option.filter(Array.isReadonlyArrayNonEmpty),
    Option.map((frames) => {
      return {
        frames,
      };
    }),
  );
};

/**
 * The exception of one error, without its causes.
 */
const exceptionOf = (cause: unknown): SentryException => {
  const value = valueOf(cause);

  const stacktrace = stacktraceOf(cause);

  let exception: SentryException = {
    type: typeOf(cause),
  };

  if (Option.isSome(value)) {
    exception = {
      ...exception,
      value: value.value,
    };
  }

  if (Option.isSome(stacktrace)) {
    exception = {
      ...exception,
      stacktrace: stacktrace.value,
    };
  }

  return exception;
};

/**
 * The error and the causes it links to, the error first, at most {@link MAX_LINKED_CAUSES} causes deep.
 */
const linkedErrorsOf = (cause: unknown): readonly unknown[] => {
  return pipe(
    Array.unfold(Option.some(cause), (current) => {
      return Option.map(current, (value) => {
        return Tuple.make(value, heldUnder(value, 'cause'));
      });
    }),
    Array.take(MAX_LINKED_CAUSES + 1),
  );
};

/**
 * The exceptions of an error and the causes it links to, the deepest cause
 * first and the error itself last with the mechanism, as Sentry reads a chain.
 */
export const exceptionChainOf = (cause: unknown, mechanism: SentryMechanism): readonly SentryException[] => {
  const exceptions = Array.map(linkedErrorsOf(cause), exceptionOf);

  return pipe(
    Array.head(exceptions),
    Option.match({
      onNone: Function.constant<readonly SentryException[]>([]),
      onSome: (main) => {
        return pipe(
          exceptions,
          Array.drop(1),
          Array.reverse,
          Array.append({
            ...main,
            mechanism,
          }),
        );
      },
    }),
  );
};

/**
 * The exceptions of a cause's first failure, else its first defect; nothing for a cause of interruptions only.
 */
export const exceptionsOfCause = <Failure>(cause: Cause.Cause<Failure>, mechanism: SentryMechanism) => {
  const reported = cause.pipe(
    Cause.findErrorOption,
    Option.orElse(() => {
      return cause.pipe(Cause.findDefect, Result.getSuccess);
    }),
  );

  return Option.map(reported, (value) => {
    return exceptionChainOf(value, mechanism);
  });
};
