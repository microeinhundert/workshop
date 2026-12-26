import { assert, describe, it } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Effect, Schema } from 'effect';

import { outcomeOf } from '#src/shared/lib/outcome-of.ts';
import { RouteNotFound } from '#src/shared/model/route-failures.ts';
import { SeatTaken } from '#tests/helpers/seat-failures.ts';

/**
 * Settles a route that declares one failure.
 */
const seatOutcome = outcomeOf(SeatTaken);

/**
 * Writes an outcome as JSON, as a class it held would show.
 */
const encodeJson = Schema.encodeUnknownEffect(Schema.fromJsonString(Schema.Unknown));

describe('Outcomes', () => {
  it.effect('gives the value of a handler', () => {
    return Effect.gen(function* () {
      const outcome = yield* seatOutcome(Effect.succeed(12));

      deepStrictEqual(outcome, {
        kind: 'done',
        value: 12,
      });
    });
  });

  it.effect('gives a declared failure as plain data', () => {
    return Effect.gen(function* () {
      const taken = SeatTaken.make({
        row: 12,
      });

      const outcome = yield* seatOutcome(Effect.fail(taken));
      const text = yield* encodeJson(outcome);

      assert.strictEqual(text, '{"failure":{"_tag":"SeatTaken","row":"12"},"kind":"failed"}');
    });
  });

  it.effect('leaves a control failure to React Router', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(seatOutcome(Effect.fail(RouteNotFound.make({}))));

      assert.strictEqual(failure._tag, 'RouteNotFound');
    });
  });
});
