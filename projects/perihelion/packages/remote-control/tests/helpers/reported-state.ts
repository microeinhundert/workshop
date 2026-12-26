import { Effect, Schema, Struct } from 'effect';

import { Level } from '#src/shared/model/desk-measures.ts';
import { ScreenPresetName } from '#src/shared/model/screen-measures.ts';
import type { StageState } from '#src/shared/model/stage-state.ts';
import { reportedLayer, RINGS, SHOWN, SHOWN_AS_READ } from '#tests/helpers/reported-screens.ts';
import { sessionQuotes } from '#tests/helpers/session-quotes.ts';

/**
 * Reads the state in an answer of `GetState` by its fields.
 */
const readStateFields = Schema.decodeUnknownEffect(
  Schema.Struct({
    ReturnValue: Schema.JsonObject,
  }),
);

/**
 * A use of a screen preset that is half in and a use of a layer of its own, as the engine writes
 * `FPerihelionScreenUseState`.
 */
const usesWith = (layer: Schema.JsonObject) => {
  return [
    {
      Crossed: 0.5,
      Use: {
        ...SHOWN,
        Layers: [],
        Overrides: [],
        Preset: 'House',
      },
    },
    {
      Crossed: 1,
      Use: {
        ...SHOWN,
        Layers: [layer],
        Overrides: [],
        Preset: '',
      },
    },
  ];
};

/**
 * The stage's state with a screen preset and two uses, written by hand from its structs: the session's state with the
 * two lists filled. `GetState` and the push of the state write it alike, an unset value as `{}`.
 */
export const filledState = Effect.gen(function* () {
  const { firstState } = yield* sessionQuotes;
  const { ReturnValue } = yield* readStateFields(firstState).pipe(Effect.orDie);
  const layer = yield* reportedLayer;

  return Struct.assign(ReturnValue, {
    ScreenPresets: [
      {
        Layers: [layer],
        Name: 'House',
      },
    ],
    Screens: usesWith(layer),
  });
});

/**
 * The state's fields of the screens as the client reads them of {@link filledState}.
 */
export const FILLED_AS_READ: Pick<StageState, 'screenPresets' | 'screens'> = {
  screenPresets: [
    {
      layers: [RINGS],
      name: ScreenPresetName.make('House'),
    },
  ],
  screens: [
    {
      crossed: Level.make(0.5),
      use: {
        ...SHOWN_AS_READ,
        preset: ScreenPresetName.make('House'),
      },
    },
    {
      crossed: Level.make(1),
      use: {
        ...SHOWN_AS_READ,
        layers: [RINGS],
      },
    },
  ],
};
