import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { withEnvironment } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Path } from 'effect';
import { TestConsole } from 'effect/testing';

import { builtStageRoot, engineRoot, inStage, passingTools, withCaptureFiles, withScriptedProcesses } from '#tests/helpers/stage-fixtures.ts';
import { lastLine, refusalsOf, runStage, stage } from '#tests/helpers/stage-runs.ts';

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Capture command', (it) => {
  it.effect('capture captures a frame and its frame times, and prints where they are', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { lines, project } = yield* runStage(['capture', '--name', 'crane', '--perf', '20'], withCaptureFiles());

      assert.include(lastLine(lines), '-AgentCapture=crane -AgentPerf=20 -AgentCaptureExit');

      const printed = yield* TestConsole.logLines;

      assert.deepStrictEqual(printed, [`captured ${path.join(project, 'Saved/Agent/crane.png')}`, `measured ${path.join(project, 'Saved/Agent/crane.perf.json')}`]);
    });
  });

  it.effect('capture prints only the frame where no frame times are asked', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { lines, project } = yield* runStage(['capture'], withCaptureFiles());

      assert.include(lastLine(lines), '-AgentCapture=front -AgentCaptureExit');

      const printed = yield* TestConsole.logLines;

      assert.deepStrictEqual(printed, [`captured ${path.join(project, 'Saved/Agent/front.png')}`]);
    });
  });

  it.effect('capture places the stage at a View and a held moment at a screen percentage', () => {
    return Effect.gen(function* () {
      const { lines } = yield* runStage(['capture', '--view', 'front-row', '--time', '16.25', '--screen-percentage', '50'], withCaptureFiles());

      assert.include(lastLine(lines), '-PerihelionView=FrontRow -PerihelionTime=16.25 -PerihelionPaused -ini:Engine:[ConsoleVariables]:r.ScreenPercentage=50 -AgentMode');
    });
  });

  it.effect('capture lets the Score play on from the moment with --playing', () => {
    return Effect.gen(function* () {
      const { lines } = yield* runStage(['capture', '--time', '46.25', '--playing'], withCaptureFiles());

      assert.include(lastLine(lines), '-PerihelionTime=46.25 -AgentMode');
    });
  });

  it.effect('capture fails with CaptureIncomplete, naming each file the engine did not write, though it exited 0', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(['capture', '--perf', '20'], withCaptureFiles(['.png']));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'CaptureIncomplete');
      assert.match(failure.message, /front\.json, front\.perf\.json$/u);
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
          inStage(project),
          withEnvironment({
            UNREAL_ENGINE_ROOT: engine,
          }),
        ),
        passingTools,
      );

      const failure = yield* Effect.flip(Effect.fromResult(run.result));

      assert.strictEqual(failure._tag, 'CaptureIncomplete');
      assert.match(failure.message, /front\.png, front\.json$/u);
    });
  });

  it.effect('capture refuses a name the engine would write under another name, before anything runs', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runStage(['capture', '--name', '../front']);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      const refusals = refusalsOf(failure);

      assert.lengthOf(refusals, 1);
      assert.match(Array.join(refusals, '\n'), /^InvalidValue: .*A capture name holds only letters, digits, _, \. and -/su);
      assert.deepStrictEqual(lines, []);
    });
  });
});
