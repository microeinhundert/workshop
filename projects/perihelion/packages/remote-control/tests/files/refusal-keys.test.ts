import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Order, Record } from 'effect';

import { Refusal } from '#src/shared/api/refusal-wire.ts';
import { callsOf, literalsOf, requireBody } from '#tests/helpers/cpp-text.ts';
import { GUARD_FILE, guardSource } from '#tests/helpers/stage-sources.ts';

/**
 * The keys of a refusal's body as the guard writes them: the first argument of each `SetStringField` call in `BodyOf`,
 * sorted.
 */
const guardKeys = (text: string) => {
  return Effect.map(Effect.fromResult(requireBody(GUARD_FILE, text, 'FString BodyOf(const FRefusal& Refusal)')), (body) => {
    const keys = Array.flatMap(callsOf(body, 'SetStringField'), (parts) => {
      return Array.take(literalsOf(Array.join(parts, ',')), 1);
    });

    return Array.sort(keys, Order.String);
  });
};

layer(NodeServices.layer)('The refusal’s keys against the stage’s guard', (it) => {
  it.effect('reads every key the guard writes into a refusal’s body, and no other', () => {
    return Effect.gen(function* () {
      const text = yield* guardSource;
      const keys = yield* guardKeys(text);

      assert.deepStrictEqual(keys, Array.sort(Record.keys(Refusal.fields), Order.String));
    });
  });
});
