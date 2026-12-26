import { assert, describe, it } from '@effect/vitest';
import { Effect, Option, Predicate } from 'effect';

import { PresetName } from '#src/shared/model/colour-preset.ts';
import { Degrees, Level } from '#src/shared/model/desk-measures.ts';
import { PassBeats } from '#src/shared/model/phaser.ts';
import type { RemoteRequest } from '#src/shared/model/remote-control.ts';
import { CrossingBeats } from '#src/shared/model/screen-crossing.ts';
import { EffectDegrees } from '#src/shared/model/screen-effect-measures.ts';
import { CycleBeats, FormCount, LayerName, ScreenPresetName, SegmentCount, VariationSeed } from '#src/shared/model/screen-measures.ts';
import { ScreenPresetRemoval, ScreenPresetsCommand } from '#src/shared/model/screen-preset.ts';
import { ScreensCommand } from '#src/shared/model/screens-command.ts';
import { SelectionCount } from '#src/shared/model/selection.ts';
import { readJson, stageCallOf } from '#tests/helpers/session-quotes.ts';
import { accepted, againstRemote, programmed } from '#tests/helpers/stage-remote-fixtures.ts';

/**
 * The body of the first request sent.
 */
const firstBody = (requests: readonly RemoteRequest[]) => {
  return Option.getOrThrow(requests[0]?.body ?? Option.none());
};

describe('Stage remote screens', () => {
  it.effect('writes a use with layers of its own as the stage takes it, and gives whether the stage plays it as asked', () => {
    return Effect.gen(function* () {
      const { requests, result } = yield* againstRemote((stageRemote) => {
        return stageRemote.setScreens(
          ScreensCommand.make({
            uses: [
              {
                crossing: {
                  beats: CrossingBeats.make(2),
                  kind: 'iris',
                  start: 'bar',
                },
                fit: 'mirror',
                frame: 'panel',
                isBackFlipped: false,
                isResynced: true,
                layers: [
                  {
                    beats: CycleBeats.make(2),
                    blend: 'max',
                    count: FormCount.make(6),
                    direction: 'backward',
                    effects: [
                      {
                        kind: 'zoom-pulse',
                      },
                      {
                        amount: EffectDegrees.make(90),
                        beats: CycleBeats.make(0),
                        kind: 'hue-shift',
                        wet: Level.make(0.5),
                      },
                      {
                        angle: EffectDegrees.make(45),
                        kind: 'glitch',
                      },
                      {
                        angle: EffectDegrees.make(-90),
                        kind: 'split',
                      },
                    ],
                    generator: 'floor-grid',
                    isMirroredAcross: true,
                    level: {
                      phaser: {
                        beats: PassBeats.make(1),
                        phases: [Degrees.make(90)],
                        steps: [
                          {
                            value: Level.make(1),
                          },
                          {
                            value: Level.make(0.2),
                          },
                        ],
                      },
                    },
                    name: LayerName.make('Floor'),
                    palette: [
                      {
                        blue: Level.make(0.2),
                        green: Level.make(0),
                        red: Level.make(0),
                      },
                      {
                        preset: PresetName.make('Accent'),
                      },
                    ],
                    seed: VariationSeed.make(7),
                    segments: SegmentCount.make(0),
                  },
                ],
                phaseAcross: Degrees.make(360),
                selection: {
                  order: 'lines',
                  wings: SelectionCount.make(2),
                },
                surfaces: 'wings',
              },
            ],
          }),
        );
      }, programmed('Looking'));

      const expected = yield* readJson(`{"Command": {"Uses": [{
        "Surfaces": "Wings",
        "Selection": {"Order": "Lines", "Wings": 2},
        "Layers": [{
          "Name": "Floor",
          "Generator": "FloorGrid",
          "Palette": [{"R": 0, "G": 0, "B": 0.2}, {"Preset": "Accent"}],
          "Beats": {"Beats": 2},
          "Direction": {"Direction": "Backward"},
          "Count": {"Values": [6]},
          "Seed": {"Seed": 7},
          "bIsMirroredAcross": {"bIsMirroredAcross": true},
          "Segments": {"Values": [0]},
          "Effects": [{"Kind": "ZoomPulse"}, {"Kind": "HueShift", "Wet": {"Values": [0.5]}, "Amount": {"Values": [90]}, "Beats": {"Beats": 0}}, {"Kind": "Glitch", "Angle": {"Values": [45]}}, {"Kind": "Split", "Angle": {"Values": [-90]}}],
          "Blend": {"Blend": "Max"},
          "Level": {"Phaser": {"Beats": 1, "Phases": [90], "Steps": [{"Value": 1}, {"Value": 0.2}]}}
        }],
        "Frame": "Panel",
        "Fit": "Mirror",
        "PhaseAcross": 360,
        "bIsBackFlipped": false,
        "bIsResynced": true,
        "Crossing": {"Kind": "Iris", "Beats": 2, "Start": "Bar"}
      }]}}`);

      assert.deepStrictEqual(firstBody(requests), stageCallOf('SetScreens', expected));
      assert.strictEqual(result.flashForecast, 'looking');
    });
  });

  it.effect('writes a use of a preset with what it changes in a layer', () => {
    return Effect.gen(function* () {
      const { requests } = yield* againstRemote((stageRemote) => {
        return stageRemote.setScreens({
          uses: [
            {
              overrides: [
                {
                  effects: [
                    {
                      kind: 'invert',
                    },
                  ],
                  name: LayerName.make('Rings'),
                },
              ],
              preset: ScreenPresetName.make('House'),
            },
          ],
        });
      }, programmed('NoneHeldBack'));

      const expected = yield* readJson('{"Command": {"Uses": [{"Preset": "House", "Overrides": [{"Name": "Rings", "Effects": [{"Kind": "Invert"}]}]}]}}');

      assert.deepStrictEqual(firstBody(requests), stageCallOf('SetScreens', expected));
    });
  });

  it.effect('stores layers under a name, and removes them by it', () => {
    return Effect.gen(function* () {
      const stored = yield* againstRemote((stageRemote) => {
        return stageRemote.setScreenPresets(
          ScreenPresetsCommand.make({
            presets: [
              {
                layers: [
                  {
                    generator: 'rings',
                    name: LayerName.make('Rings'),
                  },
                ],
                name: ScreenPresetName.make('House'),
              },
            ],
          }),
        );
      }, programmed('NoneHeldBack'));

      const removed = yield* againstRemote((stageRemote) => {
        return stageRemote.removeScreenPresets(
          ScreenPresetRemoval.make({
            names: [ScreenPresetName.make('House')],
          }),
        );
      }, accepted);

      const preset = yield* readJson('{"Command": {"Presets": [{"Name": "House", "Layers": [{"Name": "Rings", "Generator": "Rings"}]}]}}');
      const names = yield* readJson('{"Command": {"Names": ["House"]}}');

      assert.deepStrictEqual(firstBody(stored.requests), stageCallOf('SetScreenPresets', preset));
      assert.deepStrictEqual(firstBody(removed.requests), stageCallOf('RemoveScreenPresets', names));
    });
  });

  it.effect('releases the screens alone', () => {
    return Effect.gen(function* () {
      const { requests } = yield* againstRemote((stageRemote) => {
        return stageRemote.release({
          channels: ['screens'],
        });
      }, accepted);

      const expected = yield* readJson('{"Command": {"Channels": ["Screens"]}}');

      assert.deepStrictEqual(firstBody(requests), stageCallOf('Release', expected));
    });
  });

  it.effect('fails with RemoteCommandInvalid, and sends nothing, where a use shows a preset and layers of its own', () => {
    return Effect.gen(function* () {
      const { requests, result } = yield* againstRemote((stageRemote) => {
        return Effect.flip(
          stageRemote.setScreens({
            uses: [
              // @ts-expect-error A use shows a preset or layers.
              {
                layers: [
                  {
                    generator: 'rings',
                    name: LayerName.make('Rings'),
                  },
                ],
                preset: ScreenPresetName.make('House'),
              },
            ],
          }),
        );
      }, programmed('NoneHeldBack'));

      assert.isTrue(Predicate.isTagged(result, 'RemoteCommandInvalid'));
      assert.lengthOf(requests, 0);
    });
  });
});
