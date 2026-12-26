import { Effect, Schema } from 'effect';

import type { RouteControl } from '#src/shared/model/route-failures.ts';
import { outcomeDone, outcomeFailed, type RouteOutcome } from '#src/shared/model/route-outcome.ts';
import type { RouteSchema } from '#src/shared/model/route-schema.ts';

/**
 * Makes what turns the failures a route declares into data its component reads: an effect that fails with one succeeds
 * with a failed outcome, encoded by the schema, and one that gives a value with a done outcome. The control failures
 * pass through. Make it once, in a module constant.
 */
export const outcomeOf = <Failure extends RouteSchema>(failure: Failure) => {
  const isDeclared = Schema.is(failure);
  const encode = Schema.encodeEffect(failure);

  return <Value, Services>(handled: Effect.Effect<Value, Failure['Type'] | RouteControl, Services>): Effect.Effect<RouteOutcome<Value, Failure['Encoded']>, RouteControl, Services> => {
    return Effect.matchEffect(handled, {
      onFailure: (failed) => {
        if (isDeclared(failed)) {
          return encode(failed).pipe(Effect.orDie, Effect.map(outcomeFailed));
        }

        return Effect.fail(failed);
      },
      onSuccess: (value) => {
        return Effect.succeed(outcomeDone(value));
      },
    });
  };
};
