import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess } from '@effect/vitest/utils';
import { failing, type ProcessAnswer, temporaryDirectory, withEnvironment } from '@microeinhundert/test-kit';
import { Array, Effect, type FileSystem, Function, Option, Path, pipe, type PlatformError, Schema, String } from 'effect';
import { CliError, Command } from 'effect/cli';
import type { ChildProcessSpawner } from 'effect/process';
import { TestConsole } from 'effect/testing';

import { stageCommand } from '#src/app/cli/stage-command.ts';
import { AUTOMATION_REPORT_TEXT, builtStageRoot, engineRoot, inStage, passingTools, withAutomationReport, withMcpRecord, withScriptedProcesses } from '#tests/helpers/stage-fixtures.ts';

/**
 * The `stage` command line, run on the given arguments.
 */
const stage = Command.runWith(stageCommand, {
  version: '0.0.0',
});

/**
 * What the stand-in engine writes as it runs: nothing by default, the report of its Automation tests where a case gives
 * one.
 */
type EngineWrites = <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => Effect.Effect<Value, Failure | PlatformError.PlatformError, ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path | Requirements>;

/**
 * A stand-in engine that writes the report of a run in which the one Automation test passed.
 */
const passingReport: EngineWrites = (effect) => {
  return withAutomationReport(effect, '{"succeeded":1,"succeededWithWarnings":0,"failed":0,"notRun":0,"inProcess":0,"tests":[]}');
};

/**
 * Runs the command line on the arguments in a built stand-in project with a stand-in engine, every process scripted to
 * pass: the command lines it started, the folders, and how it ended.
 */
const runStage = Effect.fnUntraced(function* (args: readonly string[], engineWrites: EngineWrites = Function.identity, answer: (line: string) => ProcessAnswer = passingTools) {
  const engine = yield* engineRoot;
  const project = yield* builtStageRoot;

  const run = yield* withScriptedProcesses(
    stage(args).pipe(
      engineWrites,
      inStage(project),
      withEnvironment({
        UNREAL_ENGINE_ROOT: engine,
      }),
    ),
    answer,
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
 * The arguments of a call of the level toolset's `GetCurrentLevel`, as the client is given them: compact JSON.
 */
const LEVEL_CALL_ARGUMENTS = '{"toolset_name":"EditorToolset.LevelToolset","tool_name":"GetCurrentLevel","arguments":{}}';

/**
 * The parse failures with which the command line refused its arguments, shown with its help: each failure's tag and
 * message, none for a failure of another kind.
 */
const refusalsOf = (failure: { readonly _tag: string }) => {
  if (!Schema.is(CliError.ShowHelp)(failure)) {
    return [];
  }

  return Array.map(failure.errors, ({ _tag, message }) => {
    return `${_tag}: ${message}`;
  });
};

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

      assertSuccess(result, undefined);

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

  it.effect('test runs the Automation tests, exporting their report into the project, and passes on a report of passed tests', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { lines, project, result } = yield* runStage(['test'], passingReport);

      assertSuccess(result, undefined);
      assert.include(lastLine(lines), `-ExecCmds=Automation RunTests Perihelion; SoftQuit -ReportExportPath=${path.join(project, 'Saved/Automation/Report')}`);

      const printed = yield* TestConsole.logLines;

      assert.deepStrictEqual(printed, ['passed 1 Automation tests']);
    });
  });

  it.effect('test fails with AutomationTestsFailed, naming the failed test, where the report counts one, though the engine ended with 0', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(['test'], (effect) => {
        return withAutomationReport(effect, AUTOMATION_REPORT_TEXT);
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'AutomationTestsFailed');
      assert.strictEqual(failure.message, '1 of 2 Automation tests did not pass: Perihelion.StageSpace.Position.places the stage upstage of the audience, along +X (Fail).');
    });
  });

  it.effect('test fails with AutomationReportUnreadable where the engine wrote no report', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(['test']);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'AutomationReportUnreadable');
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
      const failure = yield* Effect.flip(Effect.fromResult(result));

      const refusals = refusalsOf(failure);

      assert.lengthOf(refusals, 1);
      assert.match(Array.join(refusals, '\n'), /^InvalidValue: .*A capture name holds only letters, digits, _, \. and -/su);
      assert.deepStrictEqual(lines, []);
    });
  });

  it.effect('mcp waits for the MCP server, then lists its tools and calls the one asked, with no Xcode check, and prints what the call answered', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const { lines, project } = yield* runStage(['mcp', '--call', 'call_tool', '--arguments', '{ "toolset_name": "EditorToolset.LevelToolset", "tool_name": "GetCurrentLevel", "arguments": {} }'], (effect) => {
        return withMcpRecord(effect, '{"pass":true,"call":{"tool":"call_tool","is_error":false,"content":["{\\"levelPath\\":\\"/Game/Maps/Stage\\"}","image"]}}');
      });

      assert.lengthOf(lines, 2);
      assert.include(Array.join(lines, '\n'), 'mcp_smoke.py wait --port 8111 --seconds 900');
      assert.include(lastLine(lines), Array.join(['mcp_smoke.py live --port 8111 --call call_tool --arguments', LEVEL_CALL_ARGUMENTS, '--out', path.join(project, 'Saved/Mcp')], ' '));

      const printed = yield* TestConsole.logLines;

      assert.deepStrictEqual(printed, ['{"levelPath":"/Game/Maps/Stage"}', 'image']);
    });
  });

  it.effect("mcp prints what a failed call answered, then fails with the client's exit code", () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(
        ['mcp', '--call', 'call_tool'],
        (effect) => {
          return withMcpRecord(effect, '{"pass":false,"call":{"tool":"call_tool","is_error":true,"content":["Tool not found"]}}');
        },
        (line) => {
          if (String.includes(line, ' live ')) {
            return failing('');
          }

          return passingTools();
        },
      );

      const failure = yield* Effect.flip(Effect.fromResult(result));
      const printed = yield* TestConsole.logLines;

      assert.strictEqual(failure._tag, 'EngineRunFailed');
      assert.deepStrictEqual(printed, ['Tool not found']);
    });
  });

  it.effect('mcp lists the tools alone, with no record to read, where no call is asked', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runStage(['mcp']);

      assertSuccess(result, undefined);
      assert.include(lastLine(lines), 'mcp_smoke.py live --port 8111');
      assert.notInclude(lastLine(lines), '--out');
    });
  });

  it.effect('mcp refuses arguments that are not a JSON object, before anything runs', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runStage(['mcp', '--call', 'call_tool', '--arguments', '[1, 2']);
      const failure = yield* Effect.flip(Effect.fromResult(result));
      const refusals = refusalsOf(failure);

      assert.lengthOf(refusals, 1);
      assert.match(Array.join(refusals, '\n'), /^InvalidValue: /u);
      assert.deepStrictEqual(lines, []);
    });
  });

  it.effect('mcp fails with McpRecordUnreadable where the client left no record of the call', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(['mcp', '--call', 'list_toolsets']);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'McpRecordUnreadable');
      assert.include(failure.message, 'Saved/Mcp');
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
