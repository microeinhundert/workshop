import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, String } from 'effect';

import { RemoteRequestFailed } from '#src/features/remote/model/remote-failures.ts';
import { CaptureRequestsRefused, SittingLate } from '#src/features/sitting/model/sitting-failures.ts';
import { recordOf } from '#tests/helpers/capture-records.ts';
import { begunLine, runSitting } from '#tests/helpers/sitting-runs.ts';
import { runStage, stage } from '#tests/helpers/stage-runs.ts';

/**
 * A request as the docs show one.
 */
const requestOf = (functionName: string) => {
  return {
    functionName,
    generateTransaction: false,
    objectPath: '/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage',
    parameters: {
      Command: {},
    },
  };
};

/**
 * A folder with a file of one request and one of two.
 */
const requestFiles = temporaryDirectory({
  'one.json': requestOf('SetShow'),
  'two.json': [requestOf('SetLasers'), requestOf('SetStrobes')],
});

layer(NodeServices.layer)('Capture command with requests', (it) => {
  it.effect('sends the stage every request in order, as the files hold them, and records them beside the frame', () => {
    return Effect.gen(function* () {
      const folder = yield* requestFiles;

      const { lines, project, result, sent } = yield* runSitting(stage(['capture', '--name', 'red', '--time', '16.25', '--request', `${folder}/one.json`, '--request', `${folder}/two.json`]), {
        requests: 3,
      });

      const expected = [requestOf('SetShow'), requestOf('SetLasers'), requestOf('SetStrobes')];

      assertSuccess(result, undefined);
      assert.deepStrictEqual(sent, expected);

      const record = yield* recordOf(project, 'red');

      assert.deepStrictEqual(record.requests, expected);
      assert.deepStrictEqual(record.taken, {
        playing: false,
        seconds: 16.25,
        view: 'floor',
      });
      assert.isTrue(
        Array.every(['-RCWebControlEnable', '-PerihelionWarned', '-PerihelionTime=16.25 -PerihelionPaused', 'Perihelion.Alternate 60 1 Agent.Capture sitting-start 1 | Agent.Capture red 30'], (part) => {
          return Array.some(lines, String.includes(part));
        }),
      );
    });
  });

  it.effect('fails with the stage’s reason, naming the request, where the stage refuses one', () => {
    return Effect.gen(function* () {
      const folder = yield* requestFiles;

      const { result } = yield* runSitting(stage(['capture', '--name', 'red', '--request', `${folder}/two.json`]), {
        answer: () => {
          return {
            body: {
              errorMessage: 'Dimmer takes 0 to 1.',
            },
            status: 403,
          };
        },
        requests: 2,
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        RemoteRequestFailed.make({
          message: 'The picture red could not be taken: the stage refused its request 1 with 403: Dimmer takes 0 to 1.',
        }),
      );
    });
  });

  it.effect('fails where the frame was begun before the stage had every request', () => {
    return Effect.gen(function* () {
      const folder = yield* requestFiles;

      const { result } = yield* runSitting(stage(['capture', '--name', 'red', '--request', `${folder}/one.json`]), {
        begun: String.concat(begunLine(0, 0), begunLine(59, 1)),
        requests: 1,
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        SittingLate.make({
          message: 'The picture red was begun before the stage was ready for it. Where a first start compiled shaders, run it again; where the picture before it settles for many frames, give that one fewer.',
        }),
      );
    });
  });

  it.effect('refuses, before the engine starts, what a frame of a held moment cannot have, naming the flags', () => {
    return Effect.gen(function* () {
      const folder = yield* requestFiles;
      const { lines, result } = yield* runStage(['capture', '--request', `${folder}/one.json`, '--playing', '--perf', '5']);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        CaptureRequestsRefused.make({
          message: 'A capture with --request holds one moment and takes one frame of it: leave out --playing, --perf. For a picture the Show plays into, give its plan to `npm run unreal:sitting`.',
        }),
      );
      assert.deepStrictEqual(lines, []);
    });
  });

  it.effect('refuses, before the engine starts, what programs the stage in a picture of the Opening, which plays without it', () => {
    return Effect.gen(function* () {
      const folder = yield* requestFiles;
      const { lines, result } = yield* runStage(['capture', '--opening', '12', '--request', `${folder}/two.json`]);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.instanceOf(failure, CaptureRequestsRefused);
      assert.include(failure.message, 'SetLasers and SetStrobes would not show in the picture');
      assert.deepStrictEqual(lines, []);
    });
  });

  it.effect('refuses the name of the picture every run with requests throws away', () => {
    return Effect.gen(function* () {
      const folder = yield* requestFiles;
      const { lines, result } = yield* runStage(['capture', '--request', `${folder}/one.json`, '--name', 'Sitting-Start']);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        CaptureRequestsRefused.make({
          message: 'Give the capture another --name than sitting-start, which every run with requests takes first and throws away.',
        }),
      );
      assert.deepStrictEqual(lines, []);
    });
  });
});
