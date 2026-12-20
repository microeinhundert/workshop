import { assert, describe, it } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { bodiesOf } from '#tests/helpers/scripted-remote-control.ts';
import { accepted, againstRemote, callOf, wireColour, wireVector } from '#tests/helpers/stage-remote-fixtures.ts';

/**
 * One of the Act's colours, in the original's linear RGB.
 */
const COLOUR = {
  blue: 1,
  green: 0.2,
  red: 0.1,
};

describe('Stage remote commands', () => {
  it.effect('calls each command function of the stage actor with its command in the original’s metres and axes', () => {
    return Effect.gen(function* () {
      const { requests } = yield* againstRemote((stageRemote) => {
        return Effect.gen(function* () {
          yield* stageRemote.setTransport({
            isPlaying: false,
            rate: 0,
            seconds: 16.25,
          });
          yield* stageRemote.setControl({
            source: 'remote',
          });
          yield* stageRemote.setView({
            pitch: -0.1,
            view: 'in-crowd',
            yaw: 0.25,
            zoom: 2,
          });
          yield* stageRemote.cue;
          yield* stageRemote.setFixtures({
            fixtures: [
              {
                aim: {
                  alongX: 0,
                  alongY: -1,
                  alongZ: 0.5,
                },
                colour: {
                  blue: 1,
                  green: 0.5,
                  red: 0.25,
                },
                index: 383,
                length: 40,
                power: 2,
                width: 0.3,
              },
            ],
          });
          yield* stageRemote.setLasers({
            apertures: [
              {
                colour: {
                  blue: 0,
                  green: 1,
                  red: 0,
                },
                index: 5,
                level: 0.8,
              },
            ],
          });
        });
      }, accepted);

      assert.deepStrictEqual(
        Array.map(requests, (request) => {
          return [request.verb, request.route];
        }),
        Array.replicate(['PUT', '/remote/object/call'], 6),
      );
      assert.deepStrictEqual(bodiesOf(requests), [
        callOf('SetTransport', {
          bIsPlaying: false,
          Rate: 0,
          Seconds: 16.25,
        }),
        callOf('SetControl', {
          Source: 'Remote',
        }),
        callOf('SetView', {
          Pitch: -0.1,
          View: 'InCrowd',
          Yaw: 0.25,
          Zoom: 2,
        }),
        callOf('Cue', {}),
        callOf('SetFixtures', {
          Fixtures: [
            {
              Aim: wireVector(0, -1, 0.5),
              Color: wireColour(0.25, 0.5, 1),
              Index: 383,
              Length: 40,
              Power: 2,
              Width: 0.3,
            },
          ],
        }),
        callOf('SetLasers', {
          Apertures: [
            {
              Color: wireColour(0, 1, 0),
              Index: 5,
              Level: 0.8,
            },
          ],
        }),
      ]);
    });
  });

  it.effect('sends the whole show state with the b of its flags and its colours opaque', () => {
    return Effect.gen(function* () {
      const { requests } = yield* againstRemote((stageRemote) => {
        return stageRemote.setShow({
          act: 3,
          answer: 6,
          areSparksVisible: true,
          areWingsVisible: false,
          beat: 100.5,
          cloudMask: 0,
          cueDim: 0.34,
          cueLook: 4,
          cueMix: 1,
          fire: 0.5,
          gel: COLOUR,
          hit: 0.25,
          ice: COLOUR,
          isIsolated: false,
          isPyroBurning: true,
          pyroAge: 0.4,
          seconds: 47.1,
          violet: COLOUR,
        });
      }, accepted);

      assert.deepStrictEqual(bodiesOf(requests), [
        callOf('SetShow', {
          Act: 3,
          Answer: 6,
          bAreSparksVisible: true,
          bAreWingsVisible: false,
          Beat: 100.5,
          bIsIsolated: false,
          bIsPyroBurning: true,
          CloudMask: 0,
          CueDim: 0.34,
          CueLook: 4,
          CueMix: 1,
          Fire: 0.5,
          Gel: wireColour(0.1, 0.2, 1),
          Hit: 0.25,
          Ice: wireColour(0.1, 0.2, 1),
          PyroAge: 0.4,
          Seconds: 47.1,
          Violet: wireColour(0.1, 0.2, 1),
        }),
      ]);
    });
  });

  it.effect('fails with RemoteCommandInvalid where a command is out of range, sending nothing', () => {
    return Effect.gen(function* () {
      const { requests, result } = yield* againstRemote((stageRemote) => {
        return stageRemote
          .setView({
            pitch: 0,
            view: 'crane',
            yaw: 0,
            zoom: 9,
          })
          .pipe(Effect.flip);
      }, accepted);

      assert.strictEqual(result._tag, 'RemoteCommandInvalid');
      assert.deepStrictEqual(requests, []);
    });
  });
});
