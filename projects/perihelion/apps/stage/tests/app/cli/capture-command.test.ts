import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { withEnvironment } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Path, Predicate, String } from 'effect';
import { CliError } from 'effect/cli';
import { TestConsole } from 'effect/testing';

import { CameraUnplaced, CaptureIncomplete } from '#src/shared/model/capture-failures.ts';
import { withCapture } from '#tests/helpers/agent-runs.ts';
import { builtStageRoot, engineRoot, inStage, passingTools, withScriptedProcesses } from '#tests/helpers/stage-fixtures.ts';
import { flagRefused, lastLine, runStage, stage } from '#tests/helpers/stage-runs.ts';

/**
 * The path of the capture command, as its help is shown for.
 */
const CAPTURE = ['stage', 'capture'];

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Capture command', (it) => {
  it.effect('capture captures a frame and its frame times, and prints where they are', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { lines, project } = yield* runStage(['capture', '--name', 'crane', '--perf', '20'], withCapture());

      assert.include(lastLine(lines), '-AgentCapture=crane -AgentCaptureFrames=30 -AgentPerf=20 -AgentCaptureExit');

      const printed = yield* TestConsole.logLines;

      assert.deepStrictEqual(printed, [`captured ${path.join(project, 'Saved/Agent/crane.png')}`, `measured ${path.join(project, 'Saved/Agent/crane.perf.json')}`]);
    });
  });

  it.effect('capture prints only the frame where no frame times are asked', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { lines, project } = yield* runStage(['capture'], withCapture());

      assert.include(lastLine(lines), '-AgentCapture=front -AgentCaptureFrames=30 -AgentCaptureExit');

      const printed = yield* TestConsole.logLines;

      assert.deepStrictEqual(printed, [`captured ${path.join(project, 'Saved/Agent/front.png')}`]);
    });
  });

  it.effect('capture lets the frame settle for the frames asked, 30 where none are given', () => {
    return Effect.gen(function* () {
      const { lines } = yield* runStage(['capture', '--frames', '240'], withCapture());

      assert.include(lastLine(lines), '-AgentCapture=front -AgentCaptureFrames=240 -AgentCaptureExit');
    });
  });

  it.effect('capture refuses to settle for no frames, before anything runs', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runStage(['capture', '--frames', '0']);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        flagRefused(CAPTURE, {
          expected: 'Expected 1 or more',
          option: 'frames',
          value: '0',
        }),
      );
      assert.deepStrictEqual(lines, []);
    });
  });

  it.effect('capture shows the show with its flashes softened with --soft-flashes, and the flash warning opened on the control --warning names', () => {
    return Effect.gen(function* () {
      const { lines } = yield* runStage(['capture', '--time', '2.8', '--soft-flashes', '--warning', 'choice'], withCapture());

      assert.include(lastLine(lines), '-PerihelionTime=2.8 -PerihelionPaused -PerihelionSoftFlashes -AgentMode -PerihelionWarning=choice -AgentCapture=front');
    });
  });

  it.effect('capture places the stage at a View and a held moment at a screen percentage', () => {
    return Effect.gen(function* () {
      const { lines } = yield* runStage(['capture', '--view', 'front-row', '--time', '16.25', '--screen-percentage', '50'], withCapture());

      assert.include(lastLine(lines), '-PerihelionView=FrontRow -PerihelionTime=16.25 -PerihelionPaused -ini:Engine:[ConsoleVariables]:r.ScreenPercentage=50 -AgentMode');
    });
  });

  it.effect('capture lets the Score play on from the moment with --playing', () => {
    return Effect.gen(function* () {
      const { lines } = yield* runStage(['capture', '--time', '46.25', '--playing'], withCapture());

      assert.include(lastLine(lines), '-PerihelionTime=46.25 -AgentMode');
    });
  });

  it.effect('capture places the camera by hand for a close-up, at a point of the stage plan looking at a target (a negative one after =), with a 50 mm lens unless told', () => {
    return Effect.gen(function* () {
      const close = yield* runStage(['capture', '--camera', '7.6,2.1,2.8', '--target=-1,1.5,0.25', '--focal-length', '85'], withCapture());
      const unnamedLens = yield* runStage(['capture', '--camera', '0,2,10', '--target', '0,1.5,0'], withCapture());

      assert.include(lastLine(close.lines), '-PerihelionCamera=7.6,2.1,2.8 -PerihelionTarget=-1,1.5,0.25 -PerihelionFocalLength=85 -AgentMode');
      assert.include(lastLine(unnamedLens.lines), '-PerihelionCamera=0,2,10 -PerihelionTarget=0,1.5,0 -PerihelionFocalLength=50 -AgentMode');
    });
  });

  it.effect('capture fails with CameraUnplaced where a camera comes without its target, a target without its camera or a focal length alone, before anything runs', () => {
    return Effect.gen(function* () {
      const cameraOnly = yield* runStage(['capture', '--camera', '0,2,10']);
      const targetOnly = yield* runStage(['capture', '--target', '0,1.5,0', '--focal-length', '35']);
      const lensOnly = yield* runStage(['capture', '--focal-length', '35']);

      const failures = yield* Effect.forEach(
        [cameraOnly, targetOnly, lensOnly],
        ({ result }) => {
          return Effect.flip(Effect.fromResult(result));
        },
        {
          concurrency: 1,
        },
      );

      const unplaced = CameraUnplaced.make({
        message: 'A camera placed by hand needs both --camera, where it stands, and --target, what it looks at.',
      });

      deepStrictEqual(failures, [unplaced, unplaced, unplaced]);
      assert.deepStrictEqual([...cameraOnly.lines, ...targetOnly.lines, ...lensOnly.lines], []);
    });
  });

  it.effect('capture --help tells to join a point that starts with a minus with =, for --camera and --target alike', () => {
    return Effect.gen(function* () {
      yield* runStage(['capture', '--help']);

      const printed = yield* TestConsole.logLines;
      const help = Array.join(Array.filter(printed, Predicate.isString), '\n');

      assert.include(help, 'as --camera=-7.6,2.1,2.8');
      assert.include(help, 'as --target=-1,1.5,0.25');
    });
  });

  it.effect('capture --help names the stage’s own camera, PerihelionCamera, and the View it watches from where none is given', () => {
    return Effect.gen(function* () {
      yield* runStage(['capture', '--help']);

      const printed = yield* TestConsole.logLines;
      const help = Array.join(Array.filter(printed, Predicate.isString), '\n');

      assert.include(help, 'The View the stage’s camera, PerihelionCamera, watches from (floor where none is given)');
      assert.notInclude(help, 'AudienceCamera');
    });
  });

  it.effect('capture refuses a point that starts with a minus after a space, which the parser reads as flags and not as the value of --camera, so it must be joined with =, before anything runs', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runStage(['capture', '--camera', '-7.6,2.1,2.8', '--target', '0,1.5,0']);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      // The parser reads each character after the minus as a short flag of its own.
      deepStrictEqual(
        failure,
        CliError.ShowHelp.make({
          commandPath: CAPTURE,
          errors: [
            CliError.InvalidValue.make({
              expected: 'X,Y,Z',
              kind: 'flag',
              option: 'camera',
              value: '',
            }),
            ...Array.map(String.split('7.6,2.1,2.8', ''), (character) => {
              return CliError.UnrecognizedOption.make({
                command: CAPTURE,
                option: `-${character}`,
                suggestions: [],
              });
            }),
          ],
        }),
      );
      assert.deepStrictEqual(lines, []);
    });
  });

  it.effect('capture refuses a point it cannot read and a focal length no lens has, before anything runs', () => {
    return Effect.gen(function* () {
      const point = yield* runStage(['capture', '--camera', '0,2', '--target', '0,1.5,0']);
      const lens = yield* runStage(['capture', '--camera', '0,2,10', '--target', '0,1.5,0', '--focal-length', '2000']);
      const pointFailure = yield* Effect.flip(Effect.fromResult(point.result));
      const lensFailure = yield* Effect.flip(Effect.fromResult(lens.result));

      deepStrictEqual(
        [pointFailure, lensFailure],
        [
          flagRefused(CAPTURE, {
            expected: 'Expected across,up,toward in metres, such as -7.6,2.1,2.8',
            option: 'camera',
            value: '0,2',
          }),
          flagRefused(CAPTURE, {
            expected: 'Expected 4 to 1000',
            option: 'focal-length',
            value: '2000',
          }),
        ],
      );
      assert.deepStrictEqual([...point.lines, ...lens.lines], []);
    });
  });

  it.effect('capture fails with CaptureIncomplete, naming each file the engine did not write, though it exited 0', () => {
    return Effect.gen(function* () {
      const { project, result } = yield* runStage(
        ['capture', '--perf', '20'],
        withCapture({
          endings: ['.png'],
        }),
      );

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        CaptureIncomplete.make({
          message: `The capture ended without writing every file into ${project}/Saved/Agent; missing: front.json, front.perf.json`,
        }),
      );
    });
  });

  it.effect('capture clears the files of an earlier capture of the name before it runs', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const project = yield* builtStageRoot;

      yield* fileSystem.makeDirectory(path.join(project, 'Saved/Agent'), {
        recursive: true,
      });
      yield* Effect.forEach(
        ['front.png', 'front.json'],
        (file) => {
          return fileSystem.writeFileString(path.join(project, 'Saved/Agent', file), 'earlier');
        },
        {
          concurrency: 'unbounded',
          discard: true,
        },
      );

      const engine = yield* engineRoot;

      const run = yield* withScriptedProcesses(
        stage(['capture']).pipe(
          withCapture({
            endings: [],
          }),
          inStage(project),
          withEnvironment({
            UNREAL_ENGINE_ROOT: engine,
          }),
        ),
        passingTools,
      );

      const failure = yield* Effect.flip(Effect.fromResult(run.result));

      deepStrictEqual(
        failure,
        CaptureIncomplete.make({
          message: `The capture ended without writing every file into ${project}/Saved/Agent; missing: front.png, front.json`,
        }),
      );
    });
  });

  it.effect('capture refuses a name the engine would write under another name, before anything runs', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runStage(['capture', '--name', '../front']);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        flagRefused(CAPTURE, {
          expected: 'Expected a name of letters, digits, _, . and - alone',
          option: 'name',
          value: '../front',
        }),
      );
      assert.deepStrictEqual(lines, []);
    });
  });
});
