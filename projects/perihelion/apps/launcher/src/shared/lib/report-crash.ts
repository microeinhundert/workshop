import { Array, Cause, Effect, ErrorReporter, Option, Predicate } from 'effect';

/**
 * What every failure the Launcher expects has: the name of its kind.
 */
interface Tagged {
  readonly _tag: string;
}

/**
 * The tag of the failure a crash came after, by whoever knows which failures to expect. Effect makes such a failure a
 * defect too and puts it before the crash; one that is alone was made a crash on purpose.
 */
const failureBefore = <Expected extends Tagged>(crashes: readonly Cause.Die[], isExpected: Predicate.Refinement<unknown, Expected>) => {
  return Option.liftPredicate(crashes, Predicate.isTupleOfAtLeast(2)).pipe(
    Option.map(([{ defect }]) => {
      return defect;
    }),
    Option.filter(isExpected),
    Option.map(({ _tag }) => {
      return _tag;
    }),
  );
};

/**
 * Makes what reports each crash of a cause. An expected failure that a finalizer crashed after is none, and only
 * logged.
 */
export const crashReporterFor = <Expected extends Tagged>(isExpected: Predicate.Refinement<unknown, Expected>) => {
  return Effect.fnUntraced(function* <Failure>(cause: Cause.Cause<Failure>) {
    const crashes = Array.filter(cause.reasons, Cause.isDieReason);
    const failure = failureBefore(crashes, isExpected);

    if (Option.isNone(failure)) {
      return yield* ErrorReporter.report(Cause.fromReasons(crashes));
    }

    yield* Effect.logWarning('failure_before_crash').pipe(Effect.annotateLogs('failure', failure.value));
    yield* ErrorReporter.report(Cause.fromReasons(Array.drop(crashes, 1)));
  });
};
