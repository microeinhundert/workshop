import { Array, Cause, type Effect, ErrorReporter, Schema } from 'effect';

import { RouteInputInvalid } from '#src/shared/model/route-failures.ts';

/**
 * Whether a defect is refused input: Effect counts a failure as a defect where a crash happened beside it, and a
 * handler may make it one.
 */
const isInputInvalid = Schema.is(RouteInputInvalid);

/**
 * Takes out of a reason why input was refused, which may repeat what the visitor sent.
 */
const withoutInput = <Failure>(reason: Cause.Reason<Failure>): Cause.Reason<Failure> => {
  if (!Cause.isDieReason(reason) || !isInputInvalid(reason.defect)) {
    return reason;
  }

  const { part } = reason.defect;

  return Cause.makeDieReason(
    RouteInputInvalid.make({
      part,
    }),
  ).annotate(Cause.reasonAnnotations(reason));
};

/**
 * Reports the crash of a route whole, every defect with its trace, but for what a visitor sent.
 */
export const reportCrash = <Failure>(cause: Cause.Cause<Failure>): Effect.Effect<void> => {
  return ErrorReporter.report(Cause.fromReasons(Array.map(cause.reasons, withoutInput)));
};
