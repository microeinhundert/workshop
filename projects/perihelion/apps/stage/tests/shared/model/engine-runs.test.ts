import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { buildRun, captureRun, editorRun, gameRun, generateRun, mcpListRun, mcpWaitRun, testRun } from '#src/shared/model/engine-runs.ts';
import type { StageLayout } from '#src/shared/model/stage-layout.ts';
import { STAND_IN_ENGINE } from '#tests/helpers/stage-fixtures.ts';

/**
 * A stage project at a fixed folder, for the run builders, which read no file.
 */
const STAGE: StageLayout = {
  automationReport: '/stage/Saved/Automation/Report',
  editorModules: '/stage/Binaries/Mac/UnrealEditor.modules',
  mcpRecord: '/stage/Saved/Mcp',
  project: '/stage/Perihelion.uproject',
  root: '/stage',
};

/**
 * The resolution of the larger comparison.
 */
const QHD = {
  height: 1440,
  width: 2560,
};

describe('Engine runs', () => {
  it('buildRun builds the editor target for the Mac with the project, in the project', () => {
    assert.deepStrictEqual(buildRun(STAND_IN_ENGINE, STAGE), {
      args: ['PerihelionEditor', 'Mac', 'Development', '-Project=/stage/Perihelion.uproject', '-WaitMutex'],
      command: STAND_IN_ENGINE.buildScript,
      cwd: '/stage',
      title: 'The build',
    });
  });

  it('generateRun runs the Generator commandlet headless in agent mode, bounded', () => {
    assert.deepStrictEqual(generateRun(STAND_IN_ENGINE, STAGE).args, ['/stage/Perihelion.uproject', '-notraceserver', '-run=PerihelionGenerate', '-AgentMode', '-ExitTimeout=3600', '-NoProgressTimeout=600']);
    assert.strictEqual(generateRun(STAND_IN_ENGINE, STAGE).command, STAND_IN_ENGINE.editorCommandLine);
  });

  it("testRun runs the project's Automation tests without rendering, writes their report and quits once they ran", () => {
    assert.deepStrictEqual(testRun(STAND_IN_ENGINE, STAGE).args, [
      '/stage/Perihelion.uproject',
      '-notraceserver',
      '-AgentMode',
      '-nullrhi',
      '-ExecCmds=Automation RunTests Perihelion; SoftQuit',
      '-ReportExportPath=/stage/Saved/Automation/Report',
      '-ExitTimeout=3600',
      '-NoProgressTimeout=600',
    ]);
  });

  it("editorRun opens the project in the editor with Epic's MCP server on the port the repository's MCP configuration names", () => {
    assert.deepStrictEqual(editorRun(STAND_IN_ENGINE, STAGE).args, ['/stage/Perihelion.uproject', '-notraceserver', '-ModelContextProtocolStartServer', '-ModelContextProtocolPort=8111']);
    assert.strictEqual(editorRun(STAND_IN_ENGINE, STAGE).command, STAND_IN_ENGINE.editor);
  });

  it("mcpWaitRun waits for the editor's MCP server with the engine's own Python and client", () => {
    assert.deepStrictEqual(mcpWaitRun(STAND_IN_ENGINE, STAGE), {
      args: ['-I', STAND_IN_ENGINE.mcpClient, 'wait', '--port', '8111', '--seconds', '900'],
      command: STAND_IN_ENGINE.python,
      cwd: '/stage',
      title: 'The wait for the MCP server',
    });
  });

  it("mcpListRun lists the editor's tools", () => {
    assert.deepStrictEqual(mcpListRun(STAND_IN_ENGINE, STAGE, Option.none()).args, ['-I', STAND_IN_ENGINE.mcpClient, 'live', '--port', '8111']);
  });

  it('mcpListRun calls one tool with its arguments, keeping the record of the call in the project', () => {
    const call = Option.some({
      arguments: '{"toolsets":["editor"]}',
      tool: 'describe_toolsets',
    });

    assert.deepStrictEqual(mcpListRun(STAND_IN_ENGINE, STAGE, call).args, ['-I', STAND_IN_ENGINE.mcpClient, 'live', '--port', '8111', '--call', 'describe_toolsets', '--arguments', '{"toolsets":["editor"]}', '--out', '/stage/Saved/Mcp']);
  });

  it('gameRun runs the game in a window of the resolution, with the Remote Control servers started', () => {
    assert.deepStrictEqual(gameRun(STAND_IN_ENGINE, STAGE, QHD).args, ['/stage/Perihelion.uproject', '-notraceserver', '-game', '-windowed', '-ResX=2560', '-ResY=1440', '-RCWebControlEnable']);
  });

  it('captureRun captures one frame under its name in agent mode and quits', () => {
    const run = captureRun(STAND_IN_ENGINE, STAGE, {
      name: 'front',
      perfSeconds: Option.none(),
      resolution: QHD,
    });

    assert.deepStrictEqual(run.args, ['/stage/Perihelion.uproject', '-notraceserver', '-game', '-windowed', '-ResX=2560', '-ResY=1440', '-AgentMode', '-AgentCapture=front', '-AgentCaptureExit', '-ExitTimeout=3600', '-NoProgressTimeout=600']);
  });

  it('captureRun also measures frame times for the seconds asked', () => {
    const run = captureRun(STAND_IN_ENGINE, STAGE, {
      name: 'front',
      perfSeconds: Option.some(20),
      resolution: QHD,
    });

    assert.include(run.args, '-AgentPerf=20');
  });
});
