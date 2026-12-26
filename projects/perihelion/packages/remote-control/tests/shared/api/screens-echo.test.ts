import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema, Struct } from 'effect';

import { reported } from '#src/shared/api/screens-echo.ts';
import { WireScreenPreset, WireScreenUse } from '#src/shared/api/screens-wire.ts';
import { LayerName, ScreenPresetName } from '#src/shared/model/screen-measures.ts';
import { ScreenPreset } from '#src/shared/model/screen-preset.ts';
import { ScreensCommand } from '#src/shared/model/screens-command.ts';
import { NO_PARAMETERS, reportedLayer, RINGS, SHOWN, SHOWN_AS_READ } from '#tests/helpers/reported-screens.ts';

/**
 * What the client reads of a use of the stage's state, given as the engine writes it.
 */
const readUse = Schema.decodeEffect(reported(WireScreenUse));

describe('The screens’ content the stage reports', () => {
  it.effect('is read as its command gave it, without the fields the command left out', () => {
    return Effect.gen(function* () {
      const written = yield* reportedLayer;

      const use = yield* readUse({
        ...SHOWN,
        Layers: [written],
        Overrides: [],
        Preset: '',
      });

      const { uses } = ScreensCommand.make({
        uses: [
          {
            ...SHOWN_AS_READ,
            layers: [RINGS],
          },
        ],
      });

      assert.deepStrictEqual([use], uses);
    });
  });

  it.effect('is read as a use of a preset where it names one, with what it changes in a layer', () => {
    return Effect.gen(function* () {
      const use = yield* readUse({
        ...SHOWN,
        Layers: [],
        Overrides: [
          Struct.assign(NO_PARAMETERS, {
            Blend: {
              Blend: 'Screen',
            },
            Name: 'Rings',
          }),
        ],
        Preset: 'House',
      });

      const { uses } = ScreensCommand.make({
        uses: [
          {
            ...SHOWN_AS_READ,
            overrides: [
              {
                blend: 'screen',
                name: LayerName.make('Rings'),
              },
            ],
            preset: ScreenPresetName.make('House'),
          },
        ],
      });

      assert.deepStrictEqual([use], uses);
    });
  });

  it.effect('is read of a stored preset too', () => {
    return Effect.gen(function* () {
      const written = yield* reportedLayer;

      const preset = yield* Schema.decodeEffect(reported(WireScreenPreset))({
        Layers: [written],
        Name: 'House',
      });

      assert.deepStrictEqual(
        preset,
        ScreenPreset.make({
          layers: [RINGS],
          name: ScreenPresetName.make('House'),
        }),
      );
    });
  });

  it.effect('is refused where it holds what no command gives, a preset beside layers', () => {
    return Effect.gen(function* () {
      const written = yield* reportedLayer;

      const { message } = yield* Effect.flip(
        readUse({
          ...SHOWN,
          Layers: [written],
          Overrides: [],
          Preset: 'House',
        }),
      );

      assert.include(message, 'Expected no such field');
    });
  });
});
