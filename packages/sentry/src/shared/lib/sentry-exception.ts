import { Array, Cause, Formatter, Function, Option, pipe, Predicate, Result, String, Tuple } from 'effect';

import type { SentryException, SentryMechanism } from '#src/shared/lib/sentry-event.ts';
import { stackFramesOf } from '#src/shared/lib/stack-frames.ts';

/**
 * The most causes an exception follows from the error itself.
 */
const MAX_LINKED_CAUSES = 5;

/**
 * The tag of a tagged failure, when it has a non-empty one.
 */
const tagOf = (cause: unknown): Option.Option<string> => {
  if (!Predicate.hasProperty(cause, '_tag') || !Predicate.isString(cause._tag)) {
    return Option.none();
  }

  return pipe(Option.some(cause._tag), Option.filter(String.isNonEmpty));
};

/**
 * The name of an error, when it is an error with a non-empty name.
 */
const nameOf = (cause: unknown): Option.Option<string> => {
  if (!Predicate.isError(cause)) {
    return Option.none();
  }

  return pipe(Option.some(cause.name), Option.filter(String.isNonEmpty));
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
  if (Predicate.isError(cause)) {
    return pipe(Option.some(cause.message), Option.filter(String.isNonEmpty));
  }

  if (Predicate.isString(cause)) {
    return Option.some(cause);
  }

  return Option.some(Formatter.format(cause));
};

/**
 * The stack frames of an error, nothing for a value without a stack or a stack without a frame.
 */
const stacktraceOf = (cause: unknown) => {
  if (!Predicate.isError(cause) || !Predicate.isString(cause.stack)) {
    return Option.none();
  }

  return pipe(
    Option.some(stackFramesOf(cause.stack)),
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
 * The cause an error links to, when it links to one.
 */
const linkedCauseOf = (cause: unknown): Option.Option<unknown> => {
  if (!Predicate.hasProperty(cause, 'cause')) {
    return Option.none();
  }

  return Option.fromUndefinedOr(cause.cause);
};

/**
 * The error and the causes it links to, the error first, at most {@link MAX_LINKED_CAUSES} causes deep.
 */
const linkedErrorsOf = (cause: unknown): readonly unknown[] => {
  return pipe(
    Array.unfold(Option.some(cause), (current) => {
      return Option.map(current, (value) => {
        return Tuple.make(value, linkedCauseOf(value));
      });
    }),
    Array.take(MAX_LINKED_CAUSES + 1),
  );
};

/**
 * The exceptions of an error and the causes it links to, the deepest cause first and the error itself last with the
 * mechanism, as Sentry reads a chain.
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
