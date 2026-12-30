import { assert, describe, it } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { unexpectedAt } from '@microeinhundert/test-kit';
import { Array, Effect, Schema, String } from 'effect';

import { Degrees, Level } from '#src/shared/model/desk-measures.ts';
import { FixtureId, FixtureIndex } from '#src/shared/model/fixtures-command.ts';
import { PanDegrees, TiltDegrees } from '#src/shared/model/head-measures.ts';
import { LaserIndex } from '#src/shared/model/lasers-command.ts';
import { LineMetres, PixelLineIndex } from '#src/shared/model/pixel-lines-command.ts';
import { RemoteCommandInvalid } from '#src/shared/model/remote-control-failures.ts';
import { ActIndex, Rate, TransportSeconds } from '#src/shared/model/show-measures.ts';
import { FlashRate, FlashSeconds, StrobeRow } from '#src/shared/model/strobes-command.ts';
import { RailIndex, TrussHeight, TrussTiltDegrees } from '#src/shared/model/trusses-command.ts';
import { PitchDegrees, ViewZoom } from '#src/shared/model/view-command.ts';
import { bodiesOf } from '#tests/helpers/scripted-remote-control.ts';
import { accepted, againstRemote, programmed } from '#tests/helpers/scripted-stage.ts';
import { readJson, sessionQuotes, stageCallOf } from '#tests/helpers/session-quotes.ts';

/**
 * A level outside 0 to 1, built past its range check, as a caller that skips the schema could send one.
 */
const OUT_OF_RANGE_LEVEL = Schema.Finite.pipe(Schema.brand('Level')).make(1.5);

describe('Stage remote commands', () => {
  it.effect('calls each function of the stage actor with the very command the stage took in the documented session', () => {
    return Effect.gen(function* () {
      const { requests } = yield* againstRemote((stageRemote) => {
        return Effect.gen(function* () {
          yield* stageRemote.setTransport({
            isPlaying: false,
            rate: Rate.make(1),
            seconds: TransportSeconds.make(16.25),
          });
          yield* stageRemote.setView({
            pitch: PitchDegrees.make(0),
            view: 'crane',
            yaw: Degrees.make(0),
            zoom: ViewZoom.make(1.5),
          });
          yield* stageRemote.setShow({
            clock: {
              act: ActIndex.make(4),
            },
            palette: {
              primary: {
                blue: Level.make(0.05),
                green: Level.make(0.1),
                red: Level.make(1),
              },
            },
          });
          yield* stageRemote.setFixtures({
            fixtures: [
              {
                group: 'rails',
                index: FixtureIndex.make(3),
                parameters: {
                  dimmer: Level.make(1),
                  pan: PanDegrees.make(30),
                  tilt: TiltDegrees.make(45),
                },
              },
            ],
          });
          yield* stageRemote.setTrusses({
            flown: [],
            rails: [
              {
                index: RailIndex.make(3),
                parameters: {
                  height: TrussHeight.make(12),
                  tilt: TrussTiltDegrees.make(10),
                },
              },
            ],
          });
          yield* stageRemote.setLasers({
            lasers: [
              {
                index: LaserIndex.make(1),
                parameters: {
                  level: Level.make(0.5),
                  pattern: 'circle',
                },
              },
            ],
          });
          yield* stageRemote.setStrobes({
            strobes: [
              {
                parameters: {
                  flashSeconds: FlashSeconds.make(0.04),
                  intensity: Level.make(1),
                  mode: 'flash',
                  rate: FlashRate.make(2),
                },
                row: StrobeRow.make(0),
              },
            ],
          });
          yield* stageRemote.setPixelLines({
            lines: [
              {
                from: LineMetres.make(20),
                line: PixelLineIndex.make(3),
                parameters: {
                  color: {
                    blue: Level.make(1),
                    green: Level.make(0.4),
                    red: Level.make(0),
                  },
                  level: Level.make(0.2),
                },
                to: LineMetres.make(40),
              },
            ],
          });
          yield* stageRemote.setFlashes({
            areSoftened: true,
            isWarningGiven: true,
          });
          yield* stageRemote.release({
            channels: ['fixtures'],
          });
          yield* stageRemote.nextAct;
          yield* stageRemote.release({});
        });
      }, programmed('NoneHeldBack'));

      assert.deepStrictEqual(
        Array.map(requests, (request) => {
          return [request.verb, request.route];
        }),
        Array.replicate(['PUT', '/remote/object/call'], 12),
      );
      const session = yield* sessionQuotes;

      assert.deepStrictEqual(bodiesOf(requests), [
        stageCallOf('SetTransport', session.setTransport),
        stageCallOf('SetView', session.setView),
        stageCallOf('SetShow', session.setShow),
        stageCallOf('SetFixtures', session.setFixtures),
        stageCallOf('SetTrusses', session.setTrusses),
        stageCallOf('SetLasers', session.setLasers),
        stageCallOf('SetStrobes', session.setStrobes),
        stageCallOf('SetPixelLines', session.setPixelLines),
        stageCallOf('SetFlashes', session.setFlashes),
        stageCallOf('Release', session.releaseFixtures),
        stageCallOf('NextAct', session.nextAct),
        stageCallOf('Release', session.releaseAll),
      ]);
    });
  });

  it.effect('holds the transport and plays it on where it stands, by a command that names no moment and no rate', () => {
    return Effect.gen(function* () {
      const { requests } = yield* againstRemote((stageRemote) => {
        return Effect.andThen(
          stageRemote.setTransport({
            isPlaying: false,
          }),
          stageRemote.setTransport({
            isPlaying: true,
          }),
        );
      }, accepted);

      const held = yield* readJson('{"Command": {"bIsPlaying": false}}');
      const playing = yield* readJson('{"Command": {"bIsPlaying": true}}');

      assert.deepStrictEqual(bodiesOf(requests), [stageCallOf('SetTransport', held), stageCallOf('SetTransport', playing)]);
    });
  });

  it.effect('writes a field left out as no field at all, and a whole group without an index as the group alone', () => {
    return Effect.gen(function* () {
      const { requests } = yield* againstRemote((stageRemote) => {
        return stageRemote.setFixtures({
          fixtures: [
            {
              group: 'flown-rear',
              parameters: {
                color: {
                  blue: Level.make(1),
                  green: Level.make(0),
                  red: Level.make(0.25),
                },
              },
            },
          ],
        });
      }, programmed('NoneHeldBack'));

      const expected = yield* readJson('{"Command": {"Fixtures": [{"Group": {"Group": "FlownRear"}, "Parameters": {"Color": {"Values": [{"R": 0.25, "G": 0, "B": 1}]}}}]}}');

      assert.deepStrictEqual(bodiesOf(requests), [stageCallOf('SetFixtures', expected)]);
    });
  });

  it.effect('fails with RemoteCommandInvalid, naming the function and the field, where a value is out of its range, sending nothing', () => {
    return Effect.gen(function* () {
      const { requests, result } = yield* againstRemote((stageRemote) => {
        return stageRemote
          .setFixtures({
            fixtures: [
              {
                id: FixtureId.make(0),
                parameters: {
                  dimmer: OUT_OF_RANGE_LEVEL,
                },
              },
            ],
          })
          .pipe(Effect.flip);
      }, accepted);

      deepStrictEqual(
        result,
        RemoteCommandInvalid.make({
          message: String.concat('The stage cannot take this SetFixtures: ', unexpectedAt(['fixtures', 0, 'parameters', 'dimmer'], '0 to 1')),
        }),
      );
      assert.deepStrictEqual(requests, []);
    });
  });
});
