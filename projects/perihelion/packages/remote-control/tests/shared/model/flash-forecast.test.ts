import { assert, layer } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { WireFlashForecast } from '#src/shared/api/flashes-wire.ts';
import { FlashForecast } from '#src/shared/model/flash-forecast.ts';
import { requireEnumNames } from '#tests/helpers/cpp-text.ts';
import { StageCpp } from '#tests/helpers/stage-sources.ts';

layer(StageCpp.layer)('The flash forecast', (it) => {
  it.effect('has a word for each value of the stage’s enum, in its order', () => {
    return Effect.gen(function* () {
      const { sources } = yield* StageCpp;
      const names = yield* Effect.fromResult(requireEnumNames('PerihelionFlashForecast.h', sources.commandStructs, 'EPerihelionFlashForecast'));
      const words = yield* Schema.decodeUnknownEffect(Schema.Array(WireFlashForecast))(names);

      assert.deepStrictEqual(words, FlashForecast.literals);
    });
  });
});
