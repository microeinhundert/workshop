import { assert, describe, it } from '@effect/vitest';
import { unexpectedAt } from '@microeinhundert/test-kit';
import { Array, Effect, Schema } from 'effect';

import { ShowParameters } from '#src/shared/model/show-parameters.ts';
import { StageTransport } from '#src/shared/model/stage-transport.ts';
import { bodiesOf } from '#tests/helpers/scripted-remote-control.ts';
import { againstRemote, programmed } from '#tests/helpers/scripted-stage.ts';
import { readJson, stageCallOf } from '#tests/helpers/session-quotes.ts';

describe('Stage remote ranges of the show and the transport', () => {
  it.effect('writes the screens’ wall level, and takes each clock and effect field up to the end of its range, the end included', () => {
    return Effect.gen(function* () {
      const show = yield* Schema.decodeEffect(ShowParameters)({
        clock: {
          act: 63,
          bar: 1124,
          beat: 4500,
          phrase: 4499,
          phraseBeat: 4500,
          seconds: 900,
          tempo: 300,
        },
        effects: {
          jets: {
            durationSeconds: 900,
            elapsed: 900,
            startSeconds: 900,
          },
        },
        screens: {
          wallLevel: 0.035,
        },
      });

      const transport = yield* Schema.decodeEffect(StageTransport)({
        isPlaying: true,
        rate: 8,
        seconds: 95,
      });

      const { requests } = yield* againstRemote((stageRemote) => {
        return Effect.andThen(stageRemote.setShow(show), stageRemote.setTransport(transport));
      }, programmed('NoneHeldBack'));

      const expectedShow = yield* readJson(`{"Command": {
        "Clock": {
          "Act": {"Act": 63},
          "Bar": {"Bar": 1124},
          "Beat": {"Beat": 4500},
          "Phrase": {"Phrase": 4499},
          "PhraseBeat": {"PhraseBeat": 4500},
          "Seconds": {"Seconds": 900},
          "Tempo": {"Tempo": 300}
        },
        "Effects": {"Jets": {"DurationSeconds": {"DurationSeconds": 900}, "Elapsed": {"Elapsed": 900}, "StartSeconds": {"StartSeconds": 900}}},
        "Screens": {"WallLevel": {"WallLevel": 0.035}}
      }}`);

      const expectedTransport = yield* readJson('{"Command": {"Seconds": {"Seconds": 95}, "bIsPlaying": true, "Rate": {"Rate": 8}}}');

      assert.deepStrictEqual(bodiesOf(requests), [stageCallOf('SetShow', expectedShow), stageCallOf('SetTransport', expectedTransport)]);
    });
  });

  it.effect('refuses a clock tempo past 300, a transport rate past 8 and an effect that runs past the 900 seconds of the longest Score', () => {
    return Effect.gen(function* () {
      const tempo = yield* Effect.flip(
        Schema.decodeEffect(ShowParameters)({
          clock: {
            tempo: 301,
          },
        }),
      );

      const rate = yield* Effect.flip(
        Schema.decodeEffect(StageTransport)({
          isPlaying: true,
          rate: 9,
          seconds: 0,
        }),
      );

      const duration = yield* Effect.flip(
        Schema.decodeEffect(ShowParameters)({
          effects: {
            flames: {
              durationSeconds: 901,
            },
          },
        }),
      );

      assert.deepStrictEqual(
        Array.map([tempo, rate, duration], (failure) => {
          return failure.message;
        }),
        [unexpectedAt(['clock', 'tempo'], '0 to 300'), unexpectedAt(['rate'], '0 to 8'), unexpectedAt(['effects', 'flames', 'durationSeconds'], '0 to 900')],
      );
    });
  });
});
