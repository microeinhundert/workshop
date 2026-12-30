import { assert, describe, it } from '@effect/vitest';
import { Array, Duration, Option, pipe, Predicate, String } from 'effect';

import { buildRun, captureRun, compileDatabaseRun, editorRun, gameRun, generateRun, globalShadersRun, mcpListRun, mcpWaitRun, testRun } from '#src/features/engine-runs/model/engine-runs.ts';
import { screenPercentageSetting } from '#src/features/placement/model/console-setting.ts';
import { FRONT, OFFLINE, QHD, STAGE } from '#tests/helpers/run-inputs.ts';
import { STAND_IN_ENGINE } from '#tests/helpers/stand-in-project.ts';

/**
 * The switches a capture run places the stage and its camera with (`-Perihelion…`,
 * and its console variables as `-ini:Engine:[ConsoleVariables]:…`), in their order,
 * of those before agent mode starts the capture: none placed after it count.
 */
const placementBeforeCapture = (args: readonly string[]) => {
  return pipe(
    args,
    Array.takeWhile((arg) => {
      return arg !== '-AgentMode';
    }),
    Array.filter(Predicate.or(String.startsWith('-Perihelion'), String.startsWith('-ini:Engine:[ConsoleVariables]:'))),
    Array.filter((arg) => {
      return !OFFLINE.includes(arg);
    }),
  );
};

describe('Engine runs', () => {
  it('buildRun builds the editor target for the Mac with the project, in the project, without the build accelerator’s server for remote helpers', () => {
    assert.deepStrictEqual(buildRun(STAND_IN_ENGINE, STAGE), {
      args: ['PerihelionEditor', 'Mac', 'Development', '-Project=/stage/Perihelion.uproject', '-WaitMutex', '-UBADisableRemote'],
      clears: [],
      command: STAND_IN_ENGINE.buildScript,
      cwd: '/stage',
      deadline: Duration.infinity,
      environment: {},
      kind: 'tool',
      title: 'The build',
    });
  });

  it("compileDatabaseRun has the build tool write the editor target's compile database into the project's lint folder, waiting for another build", () => {
    assert.deepStrictEqual(compileDatabaseRun(STAND_IN_ENGINE, STAGE), {
      args: ['PerihelionEditor', 'Mac', 'Development', '-Project=/stage/Perihelion.uproject', '-Mode=GenerateClangDatabase', '-OutputDir=/stage/Intermediate/Lint', '-WaitMutex'],
      clears: [],
      command: STAND_IN_ENGINE.buildScript,
      cwd: '/stage',
      deadline: Duration.minutes(30),
      environment: {},
      kind: 'tool',
      title: 'The compile database',
    });
  });

  it('generateRun runs the Generator commandlet headless in agent mode, bounded, without the check of every platform’s SDK, listing the files it saves', () => {
    const run = generateRun(STAND_IN_ENGINE, STAGE, Option.none());

    assert.deepStrictEqual(run.args, ['/stage/Perihelion.uproject', '-notraceserver', '-culture=en', ...OFFLINE, '-run=PerihelionGenerate', '-AgentMode', '-SavedList=/stage/Saved/Generated.txt', '-ExitTimeout=3600', '-NoProgressTimeout=600']);
    assert.strictEqual(run.command, STAND_IN_ENGINE.editorCommandLine);
    assert.deepStrictEqual(run.environment, {
      UE_SKIP_UBT_SDK_SETUP: '1',
    });
  });

  it('generateRun runs only the steps named', () => {
    assert.include(generateRun(STAND_IN_ENGINE, STAGE, Option.some('Materials,Map')).args, '-Only=Materials,Map');
  });

  it("testRun runs the project's Automation tests without rendering, writes their report and quits once they ran", () => {
    assert.deepStrictEqual(testRun(STAND_IN_ENGINE, STAGE, Option.none()).args, [
      '/stage/Perihelion.uproject',
      '-notraceserver',
      '-culture=en',
      ...OFFLINE,
      '-AgentMode',
      '-nullrhi',
      '-ExecCmds=Automation RunTests Perihelion; SoftQuit',
      '-ReportExportPath=/stage/Saved/Automation/Report',
      '-ExitTimeout=3600',
      '-NoProgressTimeout=600',
    ]);
  });

  it('globalShadersRun has the engine’s commandlet compile the global shaders for the Mac without a renderer, in agent mode', () => {
    assert.deepStrictEqual(globalShadersRun(STAND_IN_ENGINE, STAGE).args, [
      '/stage/Perihelion.uproject',
      '-notraceserver',
      '-culture=en',
      ...OFFLINE,
      '-run=CookGlobalShaders',
      '-platform=Mac',
      '-AgentMode',
      '-nullrhi',
      '-ExitTimeout=3600',
      '-NoProgressTimeout=600',
    ]);
    assert.strictEqual(globalShadersRun(STAND_IN_ENGINE, STAGE).command, STAND_IN_ENGINE.editorCommandLine);
  });

  it("editorRun opens the project in the editor with Epic's MCP server on the port the repository's MCP configuration names", () => {
    assert.deepStrictEqual(editorRun(STAND_IN_ENGINE, STAGE).args, ['/stage/Perihelion.uproject', '-notraceserver', '-culture=en', '-ModelContextProtocolStartServer', '-ModelContextProtocolPort=8111']);
    assert.strictEqual(editorRun(STAND_IN_ENGINE, STAGE).command, STAND_IN_ENGINE.editor);
  });

  it("mcpWaitRun waits for the editor's MCP server with the engine's own Python and client", () => {
    assert.deepStrictEqual(mcpWaitRun(STAND_IN_ENGINE, STAGE), {
      args: ['-I', STAND_IN_ENGINE.mcpClient, 'wait', '--port', '8111', '--seconds', '900'],
      clears: [],
      command: STAND_IN_ENGINE.python,
      cwd: '/stage',
      deadline: Duration.infinity,
      environment: {},
      kind: 'tool',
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
    assert.deepStrictEqual(mcpListRun(STAND_IN_ENGINE, STAGE, call).clears, [STAGE.mcpRecord]);
  });

  it('gameRun runs the game in a window of the resolution, with the Remote Control servers started', () => {
    const { args } = gameRun(STAND_IN_ENGINE, STAGE, {
      isWarned: false,
      resolution: QHD,
    });

    assert.deepStrictEqual(args, ['/stage/Perihelion.uproject', '-notraceserver', '-culture=en', ...OFFLINE, '-game', '-windowed', '-ResX=2560', '-ResY=1440', '-RCWebControlEnable']);
  });

  it('captureRun captures one frame under its name in agent mode and quits', () => {
    const run = captureRun(STAND_IN_ENGINE, STAGE, FRONT);

    assert.deepStrictEqual(run.args, [
      '/stage/Perihelion.uproject',
      '-notraceserver',
      '-culture=en',
      ...OFFLINE,
      '-game',
      '-windowed',
      '-ResX=2560',
      '-ResY=1440',
      '-AgentMode',
      '-AgentCapture=front',
      '-AgentCaptureFrames=30',
      '-AgentCaptureExit',
      '-ExitTimeout=3600',
      '-NoProgressTimeout=600',
    ]);
  });

  it('captureRun lets the frame settle for the frames asked', () => {
    const run = captureRun(STAND_IN_ENGINE, STAGE, {
      ...FRONT,
      frames: 240,
    });

    assert.include(run.args, '-AgentCaptureFrames=240');
  });

  it('captureRun also measures frame times for the seconds asked, in a profile it marks once the frame is written and closes after them', () => {
    const run = captureRun(STAND_IN_ENGINE, STAGE, {
      ...FRONT,
      perfSeconds: Option.some(20),
    });

    assert.includeMembers([...run.args], ['-ExecCmds=csvprofile STARTFILE=front.perf.csv,csvprofile start', '-csvExecCmds=1:Agent.Capture front 30,74:Perihelion.Alternate 21 1 Agent.PerfCapture 20 front']);
    assert.include(run.clears, `${STAGE.profiles}/front.perf.csv`);
  });

  it('captureRun places the stage at a View and a moment held still, with its console variables in their order, before the capture', () => {
    const run = captureRun(STAND_IN_ENGINE, STAGE, {
      ...FRONT,
      seconds: Option.some(16.25),
      settings: [
        screenPercentageSetting(50),
        {
          name: 'Perihelion.Air.Haze',
          value: '0',
        },
      ],
      viewName: Option.some('InCrowd'),
    });

    assert.deepStrictEqual(placementBeforeCapture(run.args), ['-PerihelionView=InCrowd', '-PerihelionTime=16.25', '-PerihelionPaused', '-ini:Engine:[ConsoleVariables]:r.ScreenPercentage=50', '-ini:Engine:[ConsoleVariables]:Perihelion.Air.Haze=0']);
  });

  it('captureRun lets the Score play on from the moment where asked', () => {
    const run = captureRun(STAND_IN_ENGINE, STAGE, {
      ...FRONT,
      isPlaying: true,
      seconds: Option.some(46.25),
    });

    assert.include(run.args, '-PerihelionTime=46.25');
    assert.notInclude(run.args, '-PerihelionPaused');
  });

  it('captureRun places the camera by hand, at a point of the stage plan looking at another, with a focal length, before the capture', () => {
    const run = captureRun(STAND_IN_ENGINE, STAGE, {
      ...FRONT,
      camera: Option.some({
        focalLength: 85,
        position: {
          across: 7.6,
          toward: 2.8,
          up: 2.1,
        },
        target: {
          across: -1,
          toward: 0.25,
          up: 1.5,
        },
      }),
    });

    assert.deepStrictEqual(placementBeforeCapture(run.args), ['-PerihelionCamera=7.6,2.1,2.8', '-PerihelionTarget=-1,1.5,0.25', '-PerihelionFocalLength=85']);
  });
});
