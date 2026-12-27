import { assert, describe, it } from '@effect/vitest';
import { Effect, Option, Predicate, Schema, Struct } from 'effect';

import { PresetName } from '#src/shared/model/colour-preset.ts';
import { Degrees, Level } from '#src/shared/model/desk-measures.ts';
import type { RemoteRequest } from '#src/shared/model/remote-control.ts';
import { ScreenDrawingRemoval, ScreenDrawingsCommand } from '#src/shared/model/screen-drawing.ts';
import { DrawingName, ElementId, LayerName, OutlineWidth, ScreenPresetName, SvgText } from '#src/shared/model/screen-measures.ts';
import { ScreensCommand } from '#src/shared/model/screens-command.ts';
import { answered } from '#tests/helpers/scripted-remote-control.ts';
import { readJson, sessionQuotes, stageCallOf } from '#tests/helpers/session-quotes.ts';
import { accepted, againstRemote, programmed } from '#tests/helpers/stage-remote-fixtures.ts';

/**
 * A drawing of one ring.
 */
const RING = SvgText.make('<svg viewBox="0 0 2 2"><circle id="ring" cx="1" cy="1" r="1"/></svg>');

/**
 * The name of the drawing every test stores or shows.
 */
const LOGO = DrawingName.make('Logo');

/**
 * Reads the state in an answer of `GetState` by its fields.
 */
const readStateFields = Schema.decodeUnknownEffect(
  Schema.Struct({
    ReturnValue: Schema.JsonObject,
  }),
);

/**
 * The body of the first request sent.
 */
const firstBody = (requests: readonly RemoteRequest[]) => {
  return Option.getOrThrow(requests[0]?.body ?? Option.none());
};

describe('Stage remote screen drawings', () => {
  it.effect('stores a drawing under a name and gives whether the stage plays what shows it as asked, and removes it by the name', () => {
    return Effect.gen(function* () {
      const stored = yield* againstRemote((stageRemote) => {
        return stageRemote.setScreenDrawings(
          ScreenDrawingsCommand.make({
            drawings: [
              {
                name: LOGO,
                svg: RING,
              },
            ],
          }),
        );
      }, programmed('SomeHeldBack'));

      const removed = yield* againstRemote((stageRemote) => {
        return stageRemote.removeScreenDrawings(
          ScreenDrawingRemoval.make({
            names: [LOGO],
          }),
        );
      }, accepted);

      const names = yield* readJson('{"Command": {"Names": ["Logo"]}}');

      assert.deepStrictEqual(
        firstBody(stored.requests),
        stageCallOf('SetScreenDrawings', {
          Command: {
            Drawings: [
              {
                Name: 'Logo',
                Svg: RING,
              },
            ],
          },
        }),
      );
      assert.strictEqual(stored.result.flashForecast, 'some-held-back');
      assert.deepStrictEqual(firstBody(removed.requests), stageCallOf('RemoveScreenDrawings', names));
    });
  });

  it.effect('writes a layer that shows a drawing as the stage takes it', () => {
    return Effect.gen(function* () {
      const { requests } = yield* againstRemote((stageRemote) => {
        return stageRemote.setScreens(
          ScreensCommand.make({
            uses: [
              {
                layers: [
                  {
                    draw: Level.make(0.5),
                    drawing: LOGO,
                    drawOrder: 'in-turn',
                    elements: [
                      {
                        color: {
                          preset: PresetName.make('Accent'),
                        },
                        draw: Level.make(1),
                        id: ElementId.make('ring'),
                        level: Level.make(0.5),
                      },
                    ],
                    fill: Level.make(0),
                    generator: 'drawing',
                    name: LayerName.make('Logo'),
                    outline: OutlineWidth.make(1.5),
                    paint: 'luminance',
                    reveal: {
                      phaser: {
                        phases: [Degrees.make(90)],
                        steps: [
                          {
                            value: Level.make(0),
                          },
                          {
                            value: Level.make(1),
                          },
                        ],
                      },
                    },
                    revealKind: 'from-centre',
                    trace: Level.make(0.2),
                  },
                ],
              },
            ],
          }),
        );
      }, programmed('NoneHeldBack'));

      const expected = yield* readJson(`{"Command": {"Uses": [{"Layers": [{
        "Name": "Logo",
        "Generator": "Drawing",
        "Drawing": "Logo",
        "Paint": {"Paint": "Luminance"},
        "Draw": {"Values": [0.5]},
        "DrawOrder": {"DrawOrder": "InTurn"},
        "Trace": {"Values": [0.2]},
        "Outline": {"Values": [1.5]},
        "Fill": {"Values": [0]},
        "Reveal": {"Phaser": {"Phases": [90], "Steps": [{"Value": 0}, {"Value": 1}]}},
        "RevealKind": {"RevealKind": "FromCentre"},
        "Elements": [{"Id": "ring", "Color": {"Color": {"Preset": "Accent"}}, "Level": {"Values": [0.5]}, "Draw": {"Values": [1]}}]
      }]}]}}`);

      assert.deepStrictEqual(firstBody(requests), stageCallOf('SetScreens', expected));
    });
  });

  it.effect('reads the drawings the stage holds with the ids of their elements, one without any as a push writes it too', () => {
    return Effect.gen(function* () {
      const { firstState } = yield* sessionQuotes;
      const { ReturnValue } = yield* readStateFields(firstState).pipe(Effect.orDie);

      const { result } = yield* againstRemote(
        (stageRemote) => {
          return stageRemote.state;
        },
        () => {
          return answered(200, {
            ReturnValue: Struct.assign(ReturnValue, {
              ScreenDrawings: [
                {
                  Elements: ['ring', 'Ring 2'],
                  Name: 'Logo',
                },
                {
                  Name: 'Crest',
                },
              ],
            }),
          });
        },
      );

      assert.deepStrictEqual(result.screenDrawings, [
        {
          elements: [ElementId.make('ring'), ElementId.make('Ring 2')],
          name: LOGO,
        },
        {
          elements: [],
          name: DrawingName.make('Crest'),
        },
      ]);
    });
  });

  it.effect('fails with RemoteCommandInvalid, and sends nothing, where two drawings of a command have one name', () => {
    return Effect.gen(function* () {
      const { requests, result } = yield* againstRemote((stageRemote) => {
        return Effect.flip(
          stageRemote.setScreenDrawings({
            drawings: [
              {
                name: LOGO,
                svg: RING,
              },
              {
                name: LOGO,
                svg: RING,
              },
            ],
          }),
        );
      }, programmed('NoneHeldBack'));

      assert.isTrue(Predicate.isTagged(result, 'RemoteCommandInvalid'));
      assert.lengthOf(requests, 0);
    });
  });

  it.effect('fails with RemoteCommandInvalid, and sends nothing, where a layer built past its check shows no drawing', () => {
    return Effect.gen(function* () {
      const { requests, result } = yield* againstRemote((stageRemote) => {
        return Effect.flip(
          stageRemote.setScreens({
            uses: [
              {
                layers: [
                  {
                    generator: 'drawing',
                    name: LayerName.make('Mark'),
                  },
                ],
              },
            ],
          }),
        );
      }, programmed('NoneHeldBack'));

      assert.isTrue(Predicate.isTagged(result, 'RemoteCommandInvalid'));
      assert.include(result.message, '["layers"][0]["drawing"]');
      assert.lengthOf(requests, 0);
    });
  });

  it.effect('fails with RemoteCommandInvalid, and sends nothing, where an override built past its check changes one element twice', () => {
    return Effect.gen(function* () {
      const ring = {
        id: ElementId.make('ring'),
      };

      const { requests, result } = yield* againstRemote((stageRemote) => {
        return Effect.flip(
          stageRemote.setScreens({
            uses: [
              {
                overrides: [
                  {
                    elements: [ring, ring],
                    name: LayerName.make('Mark'),
                  },
                ],
                preset: ScreenPresetName.make('House'),
              },
            ],
          }),
        );
      }, programmed('NoneHeldBack'));

      assert.isTrue(Predicate.isTagged(result, 'RemoteCommandInvalid'));
      assert.include(result.message, '["overrides"][0]["elements"][1]["id"]');
      assert.lengthOf(requests, 0);
    });
  });
});
