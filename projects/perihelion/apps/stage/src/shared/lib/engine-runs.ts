import { Array, Duration, Function, Option } from 'effect';

import type { CaptureRequest } from '#src/shared/model/capture-request.ts';
import { EDITOR_MCP_PORT, EDITOR_MCP_SWITCHES, EDITOR_MCP_WAIT } from '#src/shared/model/editor-mcp.ts';
import type { EngineRun } from '#src/shared/model/engine-run.ts';
import type { McpCall } from '#src/shared/model/mcp-call.ts';
import { type Resolution, resolutionSwitches } from '#src/shared/model/resolution.ts';
import type { StageLayout } from '#src/shared/model/stage-layout.ts';
import type { UnrealEngine } from '#src/shared/model/unreal-engine.ts';

/**
 * The target the build compiles: the editor with the project's runtime and editor modules, which also runs the game
 * with `-game`, the Generator and the tests.
 */
const EDITOR_TARGET = 'PerihelionEditor';

/**
 * The bounds of an unattended run (the engine's `unreal-headless-run` skill): it fails with exit code 124 after an
 * hour, and with 125 after ten minutes without a line of log, since the first run compiles shaders for many minutes.
 */
const UNATTENDED_BOUNDS = ['-ExitTimeout=3600', '-NoProgressTimeout=600'];

/**
 * The editor target, built for the Mac in the Development configuration, waiting for another build of the same engine
 * to end rather than failing.
 */
export const buildRun = (engine: UnrealEngine, stage: StageLayout): EngineRun => {
  return {
    args: [EDITOR_TARGET, 'Mac', 'Development', `-Project=${stage.project}`, '-WaitMutex'],
    command: engine.buildScript,
    cwd: stage.root,
    title: 'The build',
  };
};

/**
 * The Generator (`UPerihelionGenerateCommandlet`), headless, in agent mode: no dialogs, crashes as exit codes and a
 * result file in `Saved/Logs/`.
 */
export const generateRun = (engine: UnrealEngine, stage: StageLayout): EngineRun => {
  return {
    args: [stage.project, '-run=PerihelionGenerate', '-AgentMode', ...UNATTENDED_BOUNDS],
    command: engine.editorCommandLine,
    cwd: stage.root,
    title: 'The Generator',
  };
};

/**
 * The project's Automation tests (every test named `Perihelion.*`), headless and without rendering, ending once the
 * queue of tests is empty.
 */
export const testRun = (engine: UnrealEngine, stage: StageLayout): EngineRun => {
  return {
    args: [stage.project, '-AgentMode', '-nullrhi', '-ExecCmds=Automation RunTests Perihelion; Quit', '-TestExit=Automation Test Queue Empty', ...UNATTENDED_BOUNDS],
    command: engine.editorCommandLine,
    cwd: stage.root,
    title: 'The Automation tests',
  };
};

/**
 * The editor with the project open, serving Epic's MCP server on its port for agents.
 */
export const editorRun = (engine: UnrealEngine, stage: StageLayout): EngineRun => {
  return {
    args: [stage.project, ...EDITOR_MCP_SWITCHES],
    command: engine.editor,
    cwd: stage.root,
    title: 'The editor',
  };
};

/**
 * The engine's MCP client, waiting until the editor's MCP server answers: it fails once the wait is over without an
 * answer.
 */
export const mcpWaitRun = (engine: UnrealEngine, stage: StageLayout): EngineRun => {
  return {
    args: ['-I', engine.mcpClient, 'wait', '--port', `${EDITOR_MCP_PORT}`, '--seconds', `${Duration.toSeconds(EDITOR_MCP_WAIT)}`],
    command: engine.python,
    cwd: stage.root,
    title: 'The wait for the MCP server',
  };
};

/**
 * The engine's MCP client, listing the editor's tools and, where a call is given, calling one tool with its arguments
 * (JSON text).
 */
export const mcpListRun = (engine: UnrealEngine, stage: StageLayout, call: Option.Option<McpCall>): EngineRun => {
  const callSwitches = Option.match(call, {
    onNone: Function.constant<readonly string[]>([]),
    onSome: ({ arguments: json, tool }) => {
      return ['--call', tool, '--arguments', json];
    },
  });

  return {
    args: ['-I', engine.mcpClient, 'live', '--port', `${EDITOR_MCP_PORT}`, ...callSwitches],
    command: engine.python,
    cwd: stage.root,
    title: 'The MCP client',
  };
};

/**
 * The game in a window of the given resolution, with the Remote Control servers started, which outside the editor start
 * only for `-RCWebControlEnable`.
 */
export const gameRun = (engine: UnrealEngine, stage: StageLayout, resolution: Resolution): EngineRun => {
  return {
    args: [stage.project, '-game', '-windowed', ...resolutionSwitches(resolution), '-RCWebControlEnable'],
    command: engine.editor,
    cwd: stage.root,
    title: 'The game',
  };
};

/**
 * The game in agent mode, capturing one settled frame as `Saved/Agent/<name>.png` (with its `.json`) and, where asked,
 * frame times as `Saved/Agent/<name>.perf.json`, then quitting: exit 0 once the frame is written, 1 where it is not.
 */
export const captureRun = (engine: UnrealEngine, stage: StageLayout, request: CaptureRequest): EngineRun => {
  const perf = Option.match(request.perfSeconds, {
    onNone: Function.constant<readonly string[]>([]),
    onSome: (seconds) => {
      return [`-AgentPerf=${seconds}`];
    },
  });

  return {
    args: Array.flatten([[stage.project, '-game', '-windowed', ...resolutionSwitches(request.resolution), '-AgentMode', `-AgentCapture=${request.name}`], perf, ['-AgentCaptureExit', ...UNATTENDED_BOUNDS]]),
    command: engine.editor,
    cwd: stage.root,
    title: 'The capture',
  };
};
