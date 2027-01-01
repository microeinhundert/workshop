import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { unindent } from '@microeinhundert/effect-kit';
import { hermeticGit } from '@microeinhundert/git/testing';
import { failing } from '@microeinhundert/test-kit';
import { Array, Effect, Path, String } from 'effect';
import { TestConsole } from 'effect/testing';

import { AutomationReportUnreadable, AutomationTestsFailed } from '#src/features/automation-tests/model/automation-failures.ts';
import { EngineRunFailed } from '#src/features/engine-runs/model/engine-run-failures.ts';
import { McpRecordUnreadable } from '#src/features/mcp/model/mcp-failures.ts';
import { withCaptureFiles } from '#tests/helpers/agent-runs.ts';
import { projectWith } from '#tests/helpers/laid-out-project.ts';
import { passingTools } from '#tests/helpers/scripted-processes.ts';
import { flagRefused, lastLine, LEVEL_CALL_ARGUMENTS, passingReport, runStage, stage } from '#tests/helpers/stage-runs.ts';
import { inStage } from '#tests/helpers/stand-in-project.ts';
import { AUTOMATION_REPORT_TEXT, withAutomationReport, withMcpRecord } from '#tests/helpers/written-files.ts';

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
        `${path.join(engine, 'Engine/Build/BatchFiles/Mac/Build.sh')} PerihelionEditor Mac Development -Project=${path.join(project, 'Perihelion.uproject')} -WaitMutex -UBADisableRemote`,
      ]);
    });
  });

  it.effect('the unattended runs of the engine skip its check of every platform’s SDK, the editor keeps it', () => {
    return Effect.gen(function* () {
      /**
       * Whether each process a command started skips the engine's check of every platform's SDK.
       */
      const skipsCheck = Effect.fnUntraced(function* (args: readonly string[]) {
        const { processes } = yield* runStage(args, withCaptureFiles());

        return Array.map(processes, ({ env }) => {
          return env.variables.UE_SKIP_UBT_SDK_SETUP === '1';
        });
      });

      const skips = yield* Effect.forEach([['generate'], ['game'], ['capture'], ['editor']], skipsCheck, {
        concurrency: 1,
      });

      assert.deepStrictEqual(skips, [
        [false, false, true],
        [false, false, true],
        [false, false, true],
        [false, false, false],
      ]);
    });
  });

  it.effect('test runs the Automation tests, exporting their report into the project, and passes on a report of passed tests', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { lines, project, result } = yield* runStage(['test'], passingReport);

      assertSuccess(result, undefined);
      assert.include(lastLine(lines), `-ExecCmds=Automation RunTests Perihelion; SoftQuit -ReportExportPath=${path.join(project, 'Saved/Automation/Report')}`);

      const printed = yield* TestConsole.logLines;

      assert.deepStrictEqual(printed, ['passed 1 Automation test']);
    });
  });

  it.effect('test fails with AutomationTestsFailed, naming the failed test, where the report counts one, though the engine ended with 0', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(['test'], (effect) => {
        return withAutomationReport(effect, AUTOMATION_REPORT_TEXT);
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        AutomationTestsFailed.make({
          message: unindent`
            1 of 2 Automation tests did not pass:
            - Perihelion.StageSpace.Position.places the stage upstage of the audience, along +X (Fail)
              Expected 'How far upstage' to be 4.000000, but it was 3.000000.
              Expected 'It is upstage' to be true. [/stage/Source/Perihelion/Private/Tests/StageSpaceSpec.cpp(31)]
          `,
        }),
      );
    });
  });

  it.effect('test fails with AutomationReportUnreadable where the engine wrote no report', () => {
    return Effect.gen(function* () {
      const { project, result } = yield* runStage(['test']);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        AutomationReportUnreadable.make({
          message: `The Automation tests left no readable report in ${project}/Saved/Automation/Report: NotFound: FileSystem.readFile (${project}/Saved/Automation/Report/index.json)`,
        }),
      );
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

  it.effect('game warns its viewer of the flashes, but where --warned says that is done', () => {
    return Effect.gen(function* () {
      const usual = yield* runStage(['game']);
      const warned = yield* runStage(['game', '--warned']);

      assert.notInclude(lastLine(usual.lines), '-PerihelionWarned');
      assert.include(lastLine(warned.lines), '-RCWebControlEnable -PerihelionWarned');
    });
  });

  it.effect('game plays its sound and logs no picture, but where it is asked to be silent or to log them', () => {
    return Effect.gen(function* () {
      const usual = yield* runStage(['game']);
      const measured = yield* runStage(['game', '--silent', '--log-pictures']);

      assert.notInclude(lastLine(usual.lines), '-NonRealtimeAudio');
      assert.notInclude(lastLine(usual.lines), '-LogCmds');
      assert.include(lastLine(measured.lines), '-RCWebControlEnable -NonRealtimeAudio -LogCmds=LogPerihelionPictures Verbose');
    });
  });

  it.effect('game runs at 1920x1080 where no resolution is asked', () => {
    return Effect.gen(function* () {
      const { lines } = yield* runStage(['game']);

      assert.include(lastLine(lines), '-ResX=1920 -ResY=1080');
    });
  });

  it.effect('game refuses a resolution in scientific notation, with a side of zero or with a side beyond the safe integers, saying how one is written, before anything runs', () => {
    return Effect.gen(function* () {
      const scientific = yield* runStage(['game', '--resolution', '1e3x1440']);
      const zero = yield* runStage(['game', '--resolution', '1920x0']);
      const unsafe = yield* runStage(['game', '--resolution', '99999999999999999x1080']);
      const scientificFailure = yield* Effect.flip(Effect.fromResult(scientific.result));
      const zeroFailure = yield* Effect.flip(Effect.fromResult(zero.result));
      const unsafeFailure = yield* Effect.flip(Effect.fromResult(unsafe.result));

      deepStrictEqual(
        [scientificFailure, zeroFailure, unsafeFailure],
        Array.map(['1e3x1440', '1920x0', '99999999999999999x1080'], (resolution) => {
          return flagRefused(['stage', 'game'], {
            expected: 'Expected <width>x<height>, each a whole number above zero, such as 2560x1440',
            option: 'resolution',
            value: resolution,
          });
        }),
      );
      assert.deepStrictEqual([...scientific.lines, ...zero.lines, ...unsafe.lines], []);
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

      deepStrictEqual(
        failure,
        EngineRunFailed.make({
          exitCode: 1,
          message: 'The MCP client ended with exit code 1',
        }),
      );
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

      deepStrictEqual(
        failure,
        flagRefused(['stage', 'mcp'], {
          expected: 'Expected a JSON object, such as {"name": "Spot"}',
          option: 'arguments',
          value: '[1, 2',
        }),
      );
      assert.deepStrictEqual(lines, []);
    });
  });

  it.effect('mcp fails with McpRecordUnreadable where the client left no record of the call', () => {
    return Effect.gen(function* () {
      const { project, result } = yield* runStage(['mcp', '--call', 'list_toolsets']);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        McpRecordUnreadable.make({
          message: `The MCP client left no readable record of the call in ${project}/Saved/Mcp: NotFound: FileSystem.readFile (${project}/Saved/Mcp/mcp.json)`,
        }),
      );
    });
  });

  it.effect('format lays out the shaders, the C++ and the C# of the project, and format --check passes after it', () => {
    return Effect.gen(function* () {
      const project = yield* projectWith({
        'Shaders/Bars.ush': 'static const float  Bars=8.0;\n',
        'Source/Perihelion/Public/Beats.h': 'int Beats(){return 128;}\n',
      });

      yield* stage(['format']).pipe(inStage(project));
      yield* stage(['format', '--check']).pipe(inStage(project));

      const printed = yield* TestConsole.logLines;

      assert.deepStrictEqual(printed, ['formatted Shaders/Bars.ush', 'formatted Source/Perihelion/Public/Beats.h']);
    }).pipe(hermeticGit);
  });
});
