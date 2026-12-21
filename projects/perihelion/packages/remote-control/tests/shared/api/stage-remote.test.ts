import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Schema } from 'effect';

import { Degrees, Level, PitchDegrees, TrussHeight, TrussTiltDegrees, ViewZoom } from '#src/shared/model/desk-measures.ts';
import { FixtureId, FixtureIndex } from '#src/shared/model/fixtures-command.ts';
import { BeamDegrees, PanDegrees, TiltDegrees } from '#src/shared/model/head-measures.ts';
import { LaserIndex } from '#src/shared/model/lasers-command.ts';
import { ActIndex, Rate, Seconds, ShowSeconds, TransportSeconds } from '#src/shared/model/show-measures.ts';
import { RailIndex } from '#src/shared/model/trusses-command.ts';
import { bodiesOf } from '#tests/helpers/scripted-remote-control.ts';
import { readJson, sessionQuotes, stageCallOf } from '#tests/helpers/session-quotes.ts';
import { accepted, againstRemote } from '#tests/helpers/stage-remote-fixtures.ts';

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
            effects: {
              flames: {
                durationSeconds: Seconds.make(1.9),
                startSeconds: ShowSeconds.make(61),
              },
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
                  zoom: BeamDegrees.make(12),
                },
              },
              {
                id: FixtureId.make(7),
                parameters: {
                  shutter: Level.make(0),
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
                  pattern: 'comb',
                },
              },
            ],
          });
          yield* stageRemote.release({
            channels: ['fixtures'],
          });
          yield* stageRemote.nextAct;
          yield* stageRemote.release({});
        });
      }, accepted);

      assert.deepStrictEqual(
        Array.map(requests, (request) => {
          return [request.verb, request.route];
        }),
        Array.replicate(['PUT', '/remote/object/call'], 9),
      );
      const session = yield* sessionQuotes;

      assert.deepStrictEqual(bodiesOf(requests), [
        stageCallOf('SetTransport', session.setTransport),
        stageCallOf('SetView', session.setView),
        stageCallOf('SetShow', session.setShow),
        stageCallOf('SetFixtures', session.setFixtures),
        stageCallOf('SetTrusses', session.setTrusses),
        stageCallOf('SetLasers', session.setLasers),
        stageCallOf('Release', session.releaseFixtures),
        stageCallOf('NextAct', session.nextAct),
        stageCallOf('Release', session.releaseAll),
      ]);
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
      }, accepted);

      const expected = yield* readJson('{"Command": {"Fixtures": [{"Group": {"Group": "FlownRear"}, "Parameters": {"Color": {"Color": {"R": 0.25, "G": 0, "B": 1, "A": 1}}}}]}}');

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

      assert.strictEqual(result._tag, 'RemoteCommandInvalid');
      assert.match(result.message, /^The stage cannot take this SetFixtures: Expected a value between 0 and 1\n {2}at \["fixtures"\]\[0\]\["parameters"\]\["dimmer"\]/u);
      assert.deepStrictEqual(requests, []);
    });
  });
});
