import { Cause, Effect, ErrorReporter, Function, Option, Predicate, Struct } from 'effect';

/**
 * A failure that names itself by its tag, as every Studio failure does.
 */
interface TaggedFailure {
  readonly _tag: string;
}

/**
 * Whether a typed failure names itself by a tag.
 */
const isTagged = (value: unknown): value is TaggedFailure => {
  return Predicate.hasProperty(value, '_tag') && Predicate.isString(value._tag);
};

/**
 * Writes `log`, the log entry of an event, annotated with the tag of the failure it reports, never the failure's
 * message or cause, which may hold what a log line must not.
 */
export const logFailure = (log: Effect.Effect<void>) => {
  return (failure: TaggedFailure) => {
    return log.pipe(
      Effect.annotateLogs({
        failure: failure._tag,
      }),
    );
  };
};

/**
 * Drops the failure of an effect once `log` reported it with the failure's tag
 * (`ignoreLogged(Effect.logWarning('preview_cache_failed'))`).
 */
export const ignoreLogged = (log: Effect.Effect<void>) => {
  return <Value, Failure extends TaggedFailure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return effect.pipe(Effect.tapError(logFailure(log)), Effect.ignore);
  };
};

/**
 * Writes `log` annotated with whether the cause held a defect, whether it was only interrupted and the tag of its typed
 * failure, when it has a tagged one.
 */
const logCause = (log: Effect.Effect<void>, cause: Cause.Cause<unknown>) => {
  const logged = log.pipe(
    Effect.annotateLogs({
      defect: Cause.hasDies(cause),
      interrupted: Cause.hasInterruptsOnly(cause),
    }),
  );

  const failureTag = Cause.findErrorOption(cause).pipe(Option.filter(isTagged), Option.map(Struct.get('_tag')));

  return Option.match(failureTag, {
    onNone: Function.constant(logged),
    onSome: (failure) => {
      return logged.pipe(
        Effect.annotateLogs({
          failure,
        }),
      );
    },
  });
};

/**
 * Reports the cause of a failed effect once `log` wrote it with the tag of its typed failure, whether it held a defect
 * and whether it was only interrupted; a cause with a defect is also reported to the error reporters. The running
 * fiber's own interruption in an interruptible region is not reported, as with `Effect.tapCause`.
 */
const tapLoggedCause = (log: Effect.Effect<void>) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return effect.pipe(
      Effect.tapCause((cause) => {
        if (!Cause.hasDies(cause)) {
          return logCause(log, cause);
        }

        return Effect.andThen(ErrorReporter.report(cause), logCause(log, cause));
      }),
    );
  };
};

/**
 * Drops every failure of an effect, defects and interruptions inside its cause included, once `log` reported it with the
 * tag of its typed failure, whether it held a defect and whether it was only interrupted; a cause with a defect is also
 * reported to the error reporters. The running fiber's own interruption in an interruptible region is neither logged nor
 * dropped, as with `Effect.tapCause`.
 */
export const ignoreCauseLogged = (log: Effect.Effect<void>) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return effect.pipe(tapLoggedCause(log), Effect.ignoreCause);
  };
};

/**
 * Answers the value of an effect, or none when it fails in any way, defects included: the cause is reported as
 * `ignoreCauseLogged` does, so an optional part of a result never fails the call that carries it.
 */
export const optionalCauseLogged = (log: Effect.Effect<void>) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return effect.pipe(
      Effect.asSome,
      tapLoggedCause(log),
      Effect.catchCause(() => {
        return Effect.succeedNone;
      }),
    );
  };
};
