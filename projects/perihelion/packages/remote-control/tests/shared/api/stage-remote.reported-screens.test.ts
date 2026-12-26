import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option, Schema, Struct } from 'effect';

import { Level } from '#src/shared/model/desk-measures.ts';
import { ScreenPresetName } from '#src/shared/model/screen-measures.ts';
import { reportedLayer, RINGS, SHOWN, SHOWN_AS_READ } from '#tests/helpers/reported-screens.ts';
import { answered } from '#tests/helpers/scripted-remote-control.ts';
import { readJson, sessionQuotes, stageCallOf } from '#tests/helpers/session-quotes.ts';
import { againstRemote, programmed } from '#tests/helpers/stage-remote-fixtures.ts';

/**
 * Reads the state in an answer of `GetState` by its fields.
 */
const readStateFields = Schema.decodeUnknownEffect(
  Schema.Struct({
    ReturnValue: Schema.JsonObject,
  }),
);

/**
 * An answer of `GetState` with a screen preset, a use of it that is half in and a use of layers of its own, written by
 * hand from `FPerihelionScreenPreset` and `FPerihelionScreenUseState`: the session's state with the two lists filled.
 */
const filledState = Effect.gen(function* () {
  const { firstState } = yield* sessionQuotes;
  const { ReturnValue } = yield* readStateFields(firstState).pipe(Effect.orDie);
  const layer = yield* reportedLayer;

  return {
    ReturnValue: Struct.assign(ReturnValue, {
      ScreenPresets: [
        {
          Layers: [layer],
          Name: 'House',
        },
      ],
      Screens: [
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
      ],
    }),
  };
});

/**
 * What the state's fields of the screens say, read through `StageRemote.state`.
 */
const readFilledState = Effect.gen(function* () {
  const state = yield* filledState;

  const { result } = yield* againstRemote(
    (stageRemote) => {
      return stageRemote.state;
    },
    () => {
      return answered(200, state);
    },
  );

  return result;
});

describe('The state’s pictures, in an answer written by hand from the stage’s structs', () => {
  it.effect('are read as the command’s own forms, a preset or layers, without the empty field of the other', () => {
    return Effect.gen(function* () {
      const { screenPresets, screens } = yield* readFilledState;

      assert.deepStrictEqual(screenPresets, [
        {
          layers: [RINGS],
          name: ScreenPresetName.make('House'),
        },
      ]);
      assert.deepStrictEqual(screens, [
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
      ]);
    });
  });

  it.effect('can be sent back as they are', () => {
    return Effect.gen(function* () {
      const { screens } = yield* readFilledState;

      const uses = Array.map(screens, ({ use }) => {
        return use;
      });

      const { requests } = yield* againstRemote((stageRemote) => {
        return stageRemote.setScreens({
          uses,
        });
      }, programmed(false));

      const expected = yield* readJson(`{"Command": {"Uses": [
        {
          "Preset": "House",
          "Surfaces": "All", "Frame": "Canvas", "Fit": "Fill", "PhaseAcross": 0, "bIsBackFlipped": true, "bIsResynced": false,
          "Crossing": {"Kind": "Cut", "Beats": 4, "Start": "Now"},
          "Selection": {"Order": "Heads", "Every": 1, "Offset": 0, "Blocks": 1, "Wings": 1, "Groups": 0}
        },
        {
          "Layers": [{
            "Name": "Rings", "Generator": "Rings", "Beats": {"Beats": 0},
            "Palette": [{"Preset": "Accent"}, {"R": 0, "G": 0, "B": 0}],
            "Effects": [{"Kind": "HueShift", "Amount": {"Values": [90]}}],
            "Level": {"Swing": {"Beats": 4, "Steps": [{"Value": 0, "Width": 1, "Transition": 1}, {"Value": -0.5, "Width": 1, "Transition": 1}]}}
          }],
          "Surfaces": "All", "Frame": "Canvas", "Fit": "Fill", "PhaseAcross": 0, "bIsBackFlipped": true, "bIsResynced": false,
          "Crossing": {"Kind": "Cut", "Beats": 4, "Start": "Now"},
          "Selection": {"Order": "Heads", "Every": 1, "Offset": 0, "Blocks": 1, "Wings": 1, "Groups": 0}
        }
      ]}}`);

      assert.deepStrictEqual(Option.getOrThrow(requests[0]?.body ?? Option.none()), stageCallOf('SetScreens', expected));
    });
  });
});
