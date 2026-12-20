import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory, withEnvironment } from '@microeinhundert/test-kit';
import { Array, Effect, Function, Option, Path, pipe, Result } from 'effect';
import { Command } from 'effect/cli';
import { TestConsole } from 'effect/testing';

import { stageCommand } from '#src/app/cli/stage-command.ts';
import { builtStageRoot, engineRoot, inStage, withScriptedProcesses } from '#tests/helpers/stage-fixtures.ts';

/**
 * The `stage` command line, run on the given arguments.
 */
const stage = Command.runWith(stageCommand, {
  version: '0.0.0',
});

/**
 * Runs the command line on the arguments in a built stand-in project with a stand-in engine, every process scripted to
 * pass: the command lines it started, the folders, and how it ended.
 */
const runStage = Effect.fnUntraced(function* (args: readonly string[]) {
  const engine = yield* engineRoot;
  const project = yield* builtStageRoot;

  const run = yield* withScriptedProcesses(
    stage(args).pipe(
      inStage(project),
      withEnvironment({
        UNREAL_ENGINE_ROOT: engine,
      }),
    ),
  );

  return {
    engine,
    lines: Array.map(run.processes, ({ line }) => {
      return line;
    }),
    project,
    result: run.result,
  };
});

/**
 * The last command line a run started, empty where it started none.
 */
const lastLine = (lines: readonly string[]) => {
  return pipe(Array.last(lines), Option.getOrElse(Function.constant('')));
};

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Stage command', (it) => {
  it.effect('build checks Xcode and its Metal toolchain, then builds the editor target with the project', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { engine, lines, project, result } = yield* runStage(['build']);

      assert.isTrue(Result.isSuccess(result));

      assert.deepStrictEqual(lines, [
        'xcodebuild -license check',
        'xcrun --sdk macosx metal --version',
        `${path.join(engine, 'Engine/Build/BatchFiles/Mac/Build.sh')} PerihelionEditor Mac Development -Project=${path.join(project, 'Perihelion.uproject')} -WaitMutex`,
      ]);
    });
  });

  it.effect('generate runs the Generator commandlet', () => {
    return Effect.gen(function* () {
      const { lines } = yield* runStage(['generate']);

      assert.include(lastLine(lines), 'UnrealEditor-Cmd');
      assert.include(lastLine(lines), '-run=PerihelionGenerate');
    });
  });

  it.effect('test runs the Automation tests', () => {
    return Effect.gen(function* () {
      const { lines } = yield* runStage(['test']);

      assert.include(lastLine(lines), '-ExecCmds=Automation RunTests Perihelion; Quit');
    });
  });

  it.effect('editor opens the editor with its MCP server', () => {
    return Effect.gen(function* () {
      const { lines } = yield* runStage(['editor']);

      assert.include(lastLine(lines), 'UnrealEditor.app/Contents/MacOS/UnrealEditor');
      assert.include(lastLine(lines), '-ModelContextProtocolStartServer -ModelContextProtocolPort=8111');
    });
  });

  it.effect('game runs the game at the resolution asked, with the Remote Control servers', () => {
    return Effect.gen(function* () {
      const { lines } = yield* runStage(['game', '--resolution', '2560x1440']);

      assert.include(lastLine(lines), '-game -windowed -ResX=2560 -ResY=1440 -RCWebControlEnable');
    });
  });

  it.effect('game runs at 1920x1080 where no resolution is asked', () => {
    return Effect.gen(function* () {
      const { lines } = yield* runStage(['game']);

      assert.include(lastLine(lines), '-ResX=1920 -ResY=1080');
    });
  });

  it.effect('capture captures a frame and its frame times, and prints where they are', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { lines, project } = yield* runStage(['capture', '--name', 'crane', '--perf', '20']);

      assert.include(lastLine(lines), '-AgentCapture=crane -AgentPerf=20 -AgentCaptureExit');

      const printed = yield* TestConsole.logLines;

      assert.deepStrictEqual(printed, [`captured ${path.join(project, 'Saved/Agent/crane.png')}`, `measured ${path.join(project, 'Saved/Agent/crane.perf.json')}`]);
    });
  });

  it.effect('capture prints only the frame where no frame times are asked', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { lines, project } = yield* runStage(['capture']);

      assert.include(lastLine(lines), '-AgentCapture=front -AgentCaptureExit');

      const printed = yield* TestConsole.logLines;

      assert.deepStrictEqual(printed, [`captured ${path.join(project, 'Saved/Agent/front.png')}`]);
    });
  });

  it.effect('capture refuses a name the engine would write under another name, before anything runs', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runStage(['capture', '--name', '../front']);

      assert.isTrue(Result.isFailure(result));
      assert.deepStrictEqual(lines, []);
    });
  });

  it.effect('mcp waits for the MCP server, then lists its tools and calls the one asked, with no Xcode check', () => {
    return Effect.gen(function* () {
      const { lines } = yield* runStage(['mcp', '--call', 'list_toolsets']);

      assert.lengthOf(lines, 2);
      assert.include(Array.join(lines, '\n'), 'mcp_smoke.py wait --port 8111 --seconds 900');
      assert.include(lastLine(lines), 'mcp_smoke.py live --port 8111 --call list_toolsets --arguments {}');
    });
  });

  it.effect('format lays out the C++ and C# of the project, and format --check passes after it', () => {
    return Effect.gen(function* () {
      const project = yield* temporaryDirectory({
        '.clang-format': 'BasedOnStyle: LLVM\n',
        'Source/Perihelion/Public/Beats.h': 'int Beats(){return 128;}\n',
      });

      yield* stage(['format']).pipe(inStage(project));
      yield* stage(['format', '--check']).pipe(inStage(project));

      const printed = yield* TestConsole.logLines;

      assert.deepStrictEqual(printed, ['formatted Source/Perihelion/Public/Beats.h']);
    });
  });
});
