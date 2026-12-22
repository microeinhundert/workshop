import { assert, describe, it } from '@effect/vitest';
import { Array, Duration, Function, Option, pipe, Predicate, String } from 'effect';

import { capturePlacement, type CaptureRequest } from '#src/shared/model/capture-request.ts';
import { screenPercentageSetting } from '#src/shared/model/console-setting.ts';
import type { EngineRun } from '#src/shared/model/engine-run.ts';
import { benchRun, buildRun, captureRun, compileDatabaseRun, editorRun, gameRun, generateRun, mcpListRun, mcpWaitRun, testRun } from '#src/shared/model/engine-runs.ts';
import type { StageLayout } from '#src/shared/model/stage-layout.ts';
import { STAND_IN_ENGINE } from '#tests/helpers/stage-fixtures.ts';

/**
 * The switches that keep one run of the editor binary off the internet, as the engine reads them: the editor's usage
 * data (`UAnalyticsPrivacySettings::bSendUsageData`, read by `UEditorEngine::AreEditorAnalyticsEnabled`), the Fab
 * plugin's sign-in through the EOS SDK, and the home panel's check of the connection.
 */
const OFFLINE = ['-ini:EditorSettings:[/Script/UnrealEd.AnalyticsPrivacySettings]:bSendUsageData=False', '-DisablePlugins=Fab', '-ini:Engine:[ConsoleVariables]:HomeScreen.EnableHomeScreen=0'];

/**
 * A stage project at a fixed folder, for the run builders, which read no file.
 */
const STAGE: StageLayout = {
  automationReport: '/stage/Saved/Automation/Report',
  captures: '/stage/Saved/Agent',
  content: '/stage/Content',
  editorModules: '/stage/Binaries/Mac/UnrealEditor.modules',
  engineLine: '/stage/Saved/EngineLine',
  firstRunContent: '/stage/Saved/Generator/FirstRun',
  lintDatabase: '/stage/Intermediate/Lint',
  mcpRecord: '/stage/Saved/Mcp',
  profiles: '/stage/Saved/Profiling/CSV',
  project: '/stage/Perihelion.uproject',
  root: '/stage',
  runFiles: '/stage/Saved/Logs/Runs',
  savedList: '/stage/Saved/Generated.txt',
  sources: '/stage/Source',
};

/**
 * The resolution of the larger comparison.
 */
const QHD = {
  height: 1440,
  width: 2560,
};

/**
 * A capture of the map's own view as the Score plays, at the larger comparison's resolution, settled for the engine's
 * own 30 frames.
 */
const FRONT: CaptureRequest = {
  camera: Option.none(),
  frames: 30,
  isPlaying: false,
  name: 'front',
  perfSeconds: Option.none(),
  resolution: QHD,
  seconds: Option.none(),
  sequence: Option.none(),
  settings: [],
  viewName: Option.none(),
};

/**
 * The switches a capture run places the stage and its camera with (`-Perihelion…`, and its console variables as
 * `-ini:Engine:[ConsoleVariables]:…`), in their order, of those before agent mode starts the capture: none placed after
 * it count.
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

/**
 * How long a run may take.
 */
const deadlineOf = ({ deadline }: EngineRun) => {
  return deadline;
};

describe('Engine runs', () => {
  it('buildRun builds the editor target for the Mac with the project, in the project, without the build accelerator’s server for remote helpers', () => {
    assert.deepStrictEqual(buildRun(STAND_IN_ENGINE, STAGE), {
      args: ['PerihelionEditor', 'Mac', 'Development', '-Project=/stage/Perihelion.uproject', '-WaitMutex', '-UBADisableRemote'],
      command: STAND_IN_ENGINE.buildScript,
      cwd: '/stage',
      deadline: Duration.infinity,
      environment: {},
      title: 'The build',
    });
  });

  it("compileDatabaseRun has the build tool write the editor target's compile database into the project's lint folder, waiting for another build", () => {
    assert.deepStrictEqual(compileDatabaseRun(STAND_IN_ENGINE, STAGE), {
      args: ['PerihelionEditor', 'Mac', 'Development', '-Project=/stage/Perihelion.uproject', '-Mode=GenerateClangDatabase', '-OutputDir=/stage/Intermediate/Lint', '-WaitMutex'],
      command: STAND_IN_ENGINE.buildScript,
      cwd: '/stage',
      deadline: Duration.minutes(30),
      environment: {},
      title: 'The compile database',
    });
  });

  it('generateRun runs the Generator commandlet headless in agent mode, bounded, without the check of every platform’s SDK, listing the files it saves', () => {
    const run = generateRun(STAND_IN_ENGINE, STAGE, Option.none());

    assert.deepStrictEqual(run.args, ['/stage/Perihelion.uproject', '-notraceserver', '-culture=en', ...OFFLINE, '-run=PerihelionGenerate', '-AgentMode', '-ExitTimeout=3600', '-NoProgressTimeout=600', '-SavedList=/stage/Saved/Generated.txt']);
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

  it('every unattended run of the engine keeps off the internet, while the editor a person opens keeps the owner’s own settings (#2491)', () => {
    const unattended = [
      generateRun(STAND_IN_ENGINE, STAGE, Option.none()),
      testRun(STAND_IN_ENGINE, STAGE, Option.none()),
      gameRun(STAND_IN_ENGINE, STAGE, QHD),
      captureRun(STAND_IN_ENGINE, STAGE, FRONT),
      benchRun(STAND_IN_ENGINE, STAGE, {
        commands: ['csvprofile start'],
        placement: capturePlacement(FRONT),
        resolution: QHD,
      }),
    ];

    Array.forEach(unattended, (run) => {
      assert.includeMembers([...run.args], OFFLINE, run.title);
    });

    assert.deepStrictEqual(Array.intersection(editorRun(STAND_IN_ENGINE, STAGE).args, OFFLINE), []);
  });

  it("editorRun opens the project in the editor with Epic's MCP server on the port the repository's MCP configuration names", () => {
    assert.deepStrictEqual(editorRun(STAND_IN_ENGINE, STAGE).args, ['/stage/Perihelion.uproject', '-notraceserver', '-culture=en', '-ModelContextProtocolStartServer', '-ModelContextProtocolPort=8111']);
    assert.strictEqual(editorRun(STAND_IN_ENGINE, STAGE).command, STAND_IN_ENGINE.editor);
  });

  it("mcpWaitRun waits for the editor's MCP server with the engine's own Python and client", () => {
    assert.deepStrictEqual(mcpWaitRun(STAND_IN_ENGINE, STAGE), {
      args: ['-I', STAND_IN_ENGINE.mcpClient, 'wait', '--port', '8111', '--seconds', '900'],
      command: STAND_IN_ENGINE.python,
      cwd: '/stage',
      deadline: Duration.infinity,
      environment: {},
      title: 'The wait for the MCP server',
    });
  });

  it('every unattended run is stopped from outside once it outlived the hour the engine gives itself and its last minutes, and a run a person ends never is', () => {
    const unattended = [
      generateRun(STAND_IN_ENGINE, STAGE, Option.none()),
      testRun(STAND_IN_ENGINE, STAGE, Option.none()),
      captureRun(STAND_IN_ENGINE, STAGE, FRONT),
      benchRun(STAND_IN_ENGINE, STAGE, {
        commands: [],
        placement: FRONT,
        resolution: QHD,
      }),
    ];

    const attended = [editorRun(STAND_IN_ENGINE, STAGE), gameRun(STAND_IN_ENGINE, STAGE, QHD)];

    assert.deepStrictEqual(Array.map([...unattended, ...attended], deadlineOf), [...Array.makeBy(4, Function.constant(Duration.minutes(65))), Duration.infinity, Duration.infinity]);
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
    assert.deepStrictEqual(gameRun(STAND_IN_ENGINE, STAGE, QHD).args, ['/stage/Perihelion.uproject', '-notraceserver', '-culture=en', ...OFFLINE, '-game', '-windowed', '-ResX=2560', '-ResY=1440', '-RCWebControlEnable']);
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

  it('captureRun also measures frame times for the seconds asked', () => {
    const run = captureRun(STAND_IN_ENGINE, STAGE, {
      ...FRONT,
      perfSeconds: Option.some(20),
    });

    assert.include(run.args, '-AgentPerf=20');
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
