import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { Effect, FileSystem, Path } from 'effect';
import { TestConsole } from 'effect/testing';

import { CaptureIncomplete, CaptureSequenceRefused } from '#src/features/captures/model/capture-failures.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';
import { withCapture } from '#tests/helpers/agent-runs.ts';
import { flagRefused, lastLine, runStage } from '#tests/helpers/stage-runs.ts';

/**
 * The path of the capture command, as its help is shown for.
 */
const CAPTURE = ['stage', 'capture'];

/**
 * Leaves a frame of an earlier, longer sequence of the capture `front` in the project.
 */
const leaveEarlierFrame = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { captures } = yield* StageProject;
  const folder = path.join(captures, 'front.frames');

  yield* fileSystem.makeDirectory(folder, {
    recursive: true,
  });
  yield* fileSystem.writeFileString(path.join(folder, 'MovieFrame00007.png'), 'earlier');
});

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Capture command, a sequence of frames', (it) => {
  it.effect('capture --sequence writes that many frames of the held moment one after the other into a folder of the capture, beside its settled frame, and prints where both are', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { lines, project, result } = yield* runStage(['capture', '--name', 'floor', '--time', '16.25', '--sequence', '3'], withCapture());
      const folder = path.join(project, 'Saved/Agent/floor.frames');

      assertSuccess(result, undefined);
      assert.include(lastLine(lines), '-PerihelionTime=16.25 -PerihelionPaused -AgentMode');
      assert.include(lastLine(lines), 'r.DumpingMovie 3');

      const frames = yield* fileSystem.readDirectory(folder);
      const printed = yield* TestConsole.logLines;

      assert.sameMembers(frames, ['MovieFrame00000.png', 'MovieFrame00001.png', 'MovieFrame00002.png']);
      assert.deepStrictEqual(printed, [`captured ${path.join(project, 'Saved/Agent/floor.png')}`, `captured 3 frames in ${folder}`]);
    });
  });

  it.effect('capture --sequence tells on standard error, and films all the same, where a playing film of the Opening starts later than asked', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(['capture', '--opening', '5.4', '--playing', '--frames', '240', '--sequence', '2'], withCapture());
      const told = yield* TestConsole.errorLines;

      assertSuccess(result, undefined);
      assert.deepStrictEqual(told, ['The first frame will show the Opening at 8.167 s, not at 5.4 s: the Opening plays while the image settles for 240 frames, and nothing comes before it. To start at 5.4 s, let it settle for 157 --frames at most.']);
    });
  });

  it.effect('capture --sequence takes the frames at the rate of --frame-rate, 30 a second where none is given', () => {
    return Effect.gen(function* () {
      const usual = yield* runStage(['capture', '--sequence', '2'], withCapture());
      const asked = yield* runStage(['capture', '--sequence', '2', '--frame-rate', '60'], withCapture());

      assertSuccess(usual.result, undefined);
      assertSuccess(asked.result, undefined);
      assert.include(lastLine(usual.lines), '-Deterministic -FPS=30 ');
      assert.include(lastLine(asked.lines), '-Deterministic -FPS=60 ');
    });
  });

  it.effect('capture fails with CaptureIncomplete, saying how many of the frames of the sequence were written and where, where the engine wrote fewer', () => {
    return Effect.gen(function* () {
      const { project, result } = yield* runStage(
        ['capture', '--sequence', '60'],
        withCapture({
          frames: 58,
        }),
      );

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        CaptureIncomplete.make({
          message: `The capture wrote 58 of the 60 frames of its sequence into ${project}/Saved/Agent/front.frames.`,
        }),
      );
    });
  });

  it.effect('capture --sequence clears the frames of an earlier sequence of the name before it runs', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const { project, result } = yield* runStage(['capture', '--sequence', '2'], (effect) => {
        return Effect.andThen(leaveEarlierFrame, withCapture()(effect));
      });

      const frames = yield* fileSystem.readDirectory(path.join(project, 'Saved/Agent/front.frames'));

      assertSuccess(result, undefined);
      assert.sameMembers(frames, ['MovieFrame00000.png', 'MovieFrame00001.png']);
    });
  });

  it.effect('capture fails with CaptureSequenceRefused where a sequence also measures frame times, or a frame rate comes without a sequence, before anything runs', () => {
    return Effect.gen(function* () {
      const measured = yield* runStage(['capture', '--sequence', '60', '--perf', '20']);
      const rated = yield* runStage(['capture', '--frame-rate', '60']);
      const measuredFailure = yield* Effect.flip(Effect.fromResult(measured.result));
      const ratedFailure = yield* Effect.flip(Effect.fromResult(rated.result));

      deepStrictEqual(
        [measuredFailure, ratedFailure],
        [
          CaptureSequenceRefused.make({
            message: 'A sequence writes every frame to disk as it renders it, so its frame times are not the show’s: measure them with --perf in a capture without --sequence.',
          }),
          CaptureSequenceRefused.make({
            message: 'A --frame-rate is the rate of a sequence: give --sequence, how many frames to write, too.',
          }),
        ],
      );
      assert.deepStrictEqual([...measured.lines, ...rated.lines], []);
    });
  });

  it.effect('capture fails with CaptureSequenceRefused where a sequence is to show the flash warning, which the frames would lack, before anything runs', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runStage(['capture', '--sequence', '60', '--warning', 'start']);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        CaptureSequenceRefused.make({
          message: 'The frames of a sequence show the stage without the flash warning over it: capture the --warning without --sequence.',
        }),
      );
      assert.deepStrictEqual(lines, []);
    });
  });

  it.effect('capture refuses a sequence of one frame, which has no change to measure, before anything runs', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runStage(['capture', '--sequence', '1']);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        flagRefused(CAPTURE, {
          expected: 'Expected 2 or more',
          option: 'sequence',
          value: '1',
        }),
      );
      assert.deepStrictEqual(lines, []);
    });
  });
});
