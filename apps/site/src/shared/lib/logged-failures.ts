import { Cause, Effect } from 'effect';

/**
 * A failure that names itself by its tag, as every Studio failure does.
 */
interface TaggedFailure {
  readonly _tag: string;
}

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
 * Drops every failure of an effect, defects and interruptions included, once `log` reported it with whether it was
 * only interrupted.
 */
export const ignoreCauseLogged = (log: Effect.Effect<void>) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return effect.pipe(
      Effect.tapCause((cause) => {
        return log.pipe(
          Effect.annotateLogs({
            interrupted: Cause.hasInterruptsOnly(cause),
          }),
        );
      }),
      Effect.ignoreCause,
    );
  };
};
