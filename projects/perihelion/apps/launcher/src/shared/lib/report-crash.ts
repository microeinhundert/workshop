import { Array, Cause, Effect, ErrorReporter, Option, Predicate, Struct } from 'effect';

/**
 * The tag of the failure a crash came after. Effect makes such a failure a defect too, and puts it before the crash;
 * one that is alone was made a crash on purpose.
 */
const failureBefore = (crashes: readonly Cause.Die[]) => {
  return Option.liftPredicate(crashes, Array.isReadonlyArrayNonEmpty).pipe(
    Option.filter(({ length }) => {
      return length > 1;
    }),
    Option.map(([first]) => {
      return first.defect;
    }),
    Option.filter(Predicate.hasProperty('_tag')),
    Option.map(Struct.get('_tag')),
    Option.filter(Predicate.isString),
  );
};

/**
 * Reports each crash of a cause. An expected failure that a finalizer crashed after is none, and only logged.
 */
export const reportCrash = Effect.fnUntraced(function* <Failure>(cause: Cause.Cause<Failure>) {
  const crashes = Array.filter(cause.reasons, Cause.isDieReason);
  const failure = failureBefore(crashes);

  if (Option.isNone(failure)) {
    return yield* ErrorReporter.report(Cause.fromReasons(crashes));
  }

  yield* Effect.logWarning('failure_before_crash').pipe(Effect.annotateLogs('failure', failure.value));
  yield* ErrorReporter.report(Cause.fromReasons(Array.drop(crashes, 1)));
});
