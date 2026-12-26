import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option, Struct } from 'effect';

import { ScreenLayer } from '#src/shared/model/screen-layer.ts';
import { LayerName } from '#src/shared/model/screen-measures.ts';
import { FILLED_AS_READ, filledState } from '#tests/helpers/reported-state.ts';
import { answered } from '#tests/helpers/scripted-remote-control.ts';
import { readJson, sessionQuotes, stageCallOf } from '#tests/helpers/session-quotes.ts';
import { againstRemote, programmed } from '#tests/helpers/stage-remote-fixtures.ts';

/**
 * What the client reads of the state with pictures in it, through `StageRemote.state`.
 */
const readFilledState = Effect.gen(function* () {
  const state = yield* filledState;

  const { result } = yield* againstRemote(
    (stageRemote) => {
      return stageRemote.state;
    },
    () => {
      return answered(200, {
        ReturnValue: state,
      });
    },
  );

  return result;
});

describe('The state’s pictures', () => {
  it.effect('are read as the command’s own forms, a preset or layers, without the empty field of the other', () => {
    return Effect.gen(function* () {
      const state = yield* readFilledState;

      assert.deepStrictEqual(Struct.pick(state, ['screenPresets', 'screens']), FILLED_AS_READ);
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
      }, programmed('NoneHeldBack'));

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

  it.effect('are read by the names of two words a running stage answered over HTTP', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;

      const { result } = yield* againstRemote(
        (stageRemote) => {
          return stageRemote.state;
        },
        () => {
          return answered(200, session.programmedState);
        },
      );

      assert.strictEqual(result.flashForecast, 'some-held-back');
      assert.deepStrictEqual(
        Array.map(result.screens, ({ use }) => {
          return use.layers;
        }),
        [
          [
            ScreenLayer.make({
              effects: [
                {
                  kind: 'zoom-pulse',
                },
                {
                  kind: 'hue-shift',
                },
              ],
              generator: 'floor-grid',
              name: LayerName.make('Grid'),
            }),
            ScreenLayer.make({
              generator: 'panel-chase',
              name: LayerName.make('Chase'),
            }),
          ],
        ],
      );
    });
  });
});
