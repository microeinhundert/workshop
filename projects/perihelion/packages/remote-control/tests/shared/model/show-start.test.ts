import { assert, layer } from '@effect/vitest';
import { Array, Effect, Order, Schema } from 'effect';

import { WireShowPhase } from '#src/shared/api/show-start-wire.ts';
import { ShowPhase } from '#src/shared/model/show-start.ts';
import { requireEnumNames } from '#tests/helpers/cpp-text.ts';
import { StageCpp } from '#tests/helpers/stage-sources.ts';

layer(StageCpp.layer)('What the stage plays', (it) => {
  it.effect('has a word for each value of the stage’s enum', () => {
    return Effect.gen(function* () {
      const { sources } = yield* StageCpp;
      const names = yield* Effect.fromResult(requireEnumNames('PerihelionPhase.h', sources.commandStructs, 'EPerihelionPhase'));
      const words = yield* Schema.decodeUnknownEffect(Schema.Array(WireShowPhase))(names);

      assert.deepStrictEqual(Array.sort(words, Order.String), Array.sort(ShowPhase.literals, Order.String));
    });
  });
});
