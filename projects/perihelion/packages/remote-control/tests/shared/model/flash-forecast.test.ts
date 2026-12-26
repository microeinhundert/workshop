import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { WireFlashForecast } from '#src/shared/api/stage-wire.ts';
import { FlashForecast } from '#src/shared/model/flash-forecast.ts';
import { requireEnumNames } from '#tests/helpers/cpp-text.ts';
import { stageSources } from '#tests/helpers/stage-sources.ts';

layer(NodeServices.layer)('The flash forecast', (it) => {
  it.effect('has a word for each value of the stage’s enum, in its order', () => {
    return Effect.gen(function* () {
      const { sources } = yield* stageSources;
      const names = yield* Effect.fromResult(requireEnumNames('PerihelionFlashForecast.h', sources.commandStructs, 'EPerihelionFlashForecast'));
      const words = yield* Schema.decodeUnknownEffect(Schema.Array(WireFlashForecast))(names);

      assert.deepStrictEqual(words, FlashForecast.literals);
    });
  });
});
