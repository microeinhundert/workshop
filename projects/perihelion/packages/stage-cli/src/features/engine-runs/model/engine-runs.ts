import { Array, Duration, Function, Option, Struct } from 'effect';

import { partReportOf, type TestPart } from '#src/features/automation-tests/model/test-parts.ts';
import { measuredProfile, sequenceFolder } from '#src/features/captures/model/capture-file-names.ts';
import { captureFiles, capturePlacement, type CaptureRequest, captureSwitches, loadedSwitches } from '#src/features/captures/model/capture-request.ts';
import type { AttendedRun, EngineRun, ToolRun, UnattendedRun } from '#src/features/engine-runs/model/engine-run.ts';
import { type GameStart, gameSwitches } from '#src/features/engine-runs/model/game-switches.ts';
import { EDITOR_MCP_PORT, EDITOR_MCP_SWITCHES, EDITOR_MCP_WAIT } from '#src/features/mcp/model/editor-mcp.ts';
import type { McpCall } from '#src/features/mcp/model/mcp-call.ts';
import { type Resolution, resolutionSwitches } from '#src/features/placement/model/resolution.ts';
import { placementSwitches, type StagePlacement } from '#src/features/placement/model/stage-placement.ts';
import type { ProjectLayout } from '#src/shared/model/project-layout.ts';
import type { UnrealEngine } from '#src/shared/model/unreal-engine.ts';

/**
 * The target the build compiles: the editor with the project's runtime and editor
 * modules, which also runs the game with `-game`, the Generator and the tests.
 */
const EDITOR_TARGET = 'PerihelionEditor';

/**
 * The bounds of an unattended run, one in agent mode (the engine's `unreal-headless-run` skill), which the editor and
 * the game are not, since a person or the Director is at them: it fails with exit code 124 after an
 * hour, and with 125 after ten minutes without a line of log, since the first run compiles shaders for many minutes.
 */
const UNATTENDED_BOUNDS = ['-ExitTimeout=3600', '-NoProgressTimeout=600'];

/**
 * How long an unattended run may take before it is stopped from outside: past the hour the engine
 * gives itself ({@link UNATTENDED_BOUNDS}) and the two minutes it then takes at most to end. The
 * engine keeps its bounds in a thread of its own process (`FWatchdog`, `RunResult.cpp`), so a
 * process that hangs as it crashes may outlive them, and would hold the host's engine line.
 */
const UNATTENDED_DEADLINE = Duration.minutes(65);

/**
 * How long the build tool may take to write the compile database before it is stopped: it takes about a minute, but
 * with `-WaitMutex` it first waits for another build tool of the machine to finish, such as a full build.
 */
const COMPILE_DATABASE_DEADLINE = Duration.minutes(30);

/**
 * The switches every run of the engine takes: `-notraceserver` keeps the engine from starting
 * Unreal Insights' trace server, which listens on every interface (ports 1981 and 1989) and
 * which nothing here reads, and `-culture=en` writes the engine's messages in English
 * whatever the machine's language, so a log reads, and is searched, the same on every machine.
 */
const ENGINE_SWITCHES = ['-notraceserver', '-culture=en'];

/**
 * The switches of every run but the editor a person opens, the game a person plays included: those of every run, and,
 * for this run alone, none of the four things an engine run reaches the internet for (issues #2491 and #2698,
 * ADR 0037), the first three of them where it is no commandlet:
 *
 * - The editor's usage data, which it sends to `datarouter.ol.epicgames.com`
 *   (`FEngineAnalytics::Initialize`, gated on `UEditorEngine::AreEditorAnalyticsEnabled`, which reads
 *   `bSendUsageData` of `UAnalyticsPrivacySettings` in `EditorSettings.ini`); off, a crash report's
 *   client is also started with `-NoAnalytics` (`MacPlatformMisc.cpp`, `UnixPlatformCrashContext.cpp`).
 * - The Fab plugin, which signs in through the EOS SDK as it starts (`FabAuthentication::Init`), fetching the SDK's
 *   configuration from Epic and starting an EOS analytics session; nothing of the stage uses it.
 * - The home panel, which asks `www.google.com/generate_204` every few seconds whether the internet answers
 *   (`SHomeScreen::CheckInternetConnection`), behind the read-only `HomeScreen.EnableHomeScreen`.
 * - The report of a crash or an ensure that nobody is asked about, the log and the command line with it, which the
 *   engine's crash program posts to `datarouter.ol.epicgames.com` where `bSendUnattendedBugReports` of
 *   `UCrashReportsPrivacySettings` allows it, as it does by default; off, the program does not start, and the engine
 *   writes no folder for it (`FMacCrashContext::GenerateInfoAndLaunchCrashReporter`,
 *   `FUnixCrashContext::GenerateCrashInfoAndLaunchReporter`). An ensure asks nobody in a game a person plays either.
 *
 * None of them is saved: the editor a person opens keeps the owner's own choices (Editor Preferences, Privacy, Usage
 * Data and Send Unattended Bug Reports; the Fab plugin; the home panel).
 */
const OFFLINE_SWITCHES = [
  ...ENGINE_SWITCHES,
  '-ini:EditorSettings:[/Script/UnrealEd.AnalyticsPrivacySettings]:bSendUsageData=False',
  '-ini:EditorSettings:[/Script/UnrealEd.CrashReportsPrivacySettings]:bSendUnattendedBugReports=False',
  '-DisablePlugins=Fab',
  '-ini:Engine:[ConsoleVariables]:HomeScreen.EnableHomeScreen=0',
];

/**
 * The environment of a run that adds nothing to what it inherits.
 */
const INHERITED = {};

/**
 * The environment of every run of the editor binary but the editor a person opens: it skips the check of every
 * platform's SDK that the editor starts UnrealBuildTool for (`-Mode=ValidatePlatforms -AllPlatforms`), whose
 * reports of the SDKs of systems this machine never builds for read like errors, and takes every platform as valid,
 * as the engine does for its programs (`NeedsToRunSetupPlatformsUBT` in `TargetPlatformManagerModule.cpp`). The
 * editor a person opens keeps the check, so its platform menus stay true.
 */
const NO_SDK_CHECK = {
  UE_SKIP_UBT_SDK_SETUP: '1',
};

/**
 * What an unattended run of the engine is told apart by: its program, its title, what it clears, and its arguments
 * between those every such run takes ({@link unattendedRun}).
 */
type UnattendedParts = Pick<UnattendedRun, 'args' | 'clears' | 'command' | 'title'>;

/**
 * An unattended run of the engine with the project: off the internet, without the
 * check of every platform's SDK, and bounded from inside and from outside.
 */
const unattendedRun = (stage: ProjectLayout, { args, clears, command, title }: UnattendedParts): UnattendedRun => {
  return {
    args: [stage.project, ...OFFLINE_SWITCHES, ...args, ...UNATTENDED_BOUNDS],
    clears,
    command,
    cwd: stage.root,
    deadline: UNATTENDED_DEADLINE,
    environment: NO_SDK_CHECK,
    kind: 'unattended',
    title,
  };
};

/**
 * The editor target, built for this system in the Development configuration, waiting for another build of
 * the same engine to end rather than failing. `-UBADisableRemote` keeps the build accelerator from starting
 * its server for remote helpers, which would listen on every interface (`0.0.0.0:1345`) while the build runs
 * and which no helper here uses; the build still runs its actions through the accelerator on this machine.
 */
export const buildRun = (engine: UnrealEngine, stage: ProjectLayout): ToolRun => {
  return {
    args: [EDITOR_TARGET, engine.platform.name, 'Development', `-Project=${stage.project}`, '-WaitMutex', '-UBADisableRemote', ...engine.platform.buildSwitches],
    // The next build starts from what the last one left.
    clears: [],
    command: engine.buildScript,
    cwd: stage.root,
    deadline: Duration.infinity,
    environment: INHERITED,
    kind: 'tool',
    title: 'The build',
  };
};

/**
 * The build tool writing the editor target's compile database (`-Mode=GenerateClangDatabase`) into the project's lint
 * folder rather than the engine's root, which every project shares. It compiles nothing but runs the reflection tool,
 * so the generated headers the sources include are current, and it waits for another build of the same engine to end.
 */
export const compileDatabaseRun = (engine: UnrealEngine, stage: ProjectLayout): ToolRun => {
  return {
    args: [EDITOR_TARGET, engine.platform.name, 'Development', `-Project=${stage.project}`, '-Mode=GenerateClangDatabase', `-OutputDir=${stage.lintDatabase}`, '-WaitMutex'],
    // The folder also holds the analysis's own database, which
    // clang-tidy reads on after a run that only renews the headers.
    clears: [],
    command: engine.buildScript,
    cwd: stage.root,
    deadline: COMPILE_DATABASE_DEADLINE,
    environment: INHERITED,
    kind: 'tool',
    title: 'The compile database',
  };
};

/**
 * The Generator (`UPerihelionGenerateCommandlet`), headless, in agent mode: no dialogs, crashes as exit
 * codes and a result file. It lists the files it saved below `Content/` in the stage's saved list (`-SavedList=`),
 * which a result file cannot hold: the engine keeps no more than 200 of a run's records in it.
 */
export const generateRun = (engine: UnrealEngine, stage: ProjectLayout, steps: Option.Option<string>): UnattendedRun => {
  const only = Option.match(steps, {
    onNone: Function.constant<readonly string[]>([]),
    onSome: (names) => {
      return [`-Only=${names}`];
    },
  });

  return unattendedRun(stage, {
    args: ['-run=PerihelionGenerate', ...only, '-AgentMode', `-SavedList=${stage.savedList}`],
    clears: [stage.savedList],
    command: engine.editorCommandLine,
    title: 'The Generator',
  });
};

/**
 * Which of the project's Automation tests a run is for: those whose names start with one of some
 * prefixes, or every one where there is none, and the part of them it runs, or all where it runs alone.
 */
interface TestChoice {
  readonly prefixes: readonly string[];
  readonly testPart: Option.Option<TestPart>;
}

/**
 * The tests `Automation RunTests` runs: every test named `Perihelion…`, or with
 * prefixes only those whose names start with one of them (`^`, the engine's mark
 * for a match from the start, and `+` between two, `AutomationCommandline.cpp`).
 */
const testsMatched = (prefixes: readonly string[]) => {
  if (Array.isReadonlyArrayEmpty(prefixes)) {
    return 'Perihelion';
  }

  const starts = Array.map(prefixes, (prefix) => {
    return `^${prefix}`;
  });

  return Array.join(starts, '+');
};

/**
 * How long the engine waits for a sound device to take what it was told before it goes on without it, milliseconds: the
 * tests' devices render on request alone and never answer, so the engine's own second is a second lost each time.
 */
const DEVICE_WAIT = '-ini:Engine:[ConsoleVariables]:au.CommandBufferFlushWaitTimeMs=20';

/**
 * What tells the engine which tests to run, in a part of them the switches that keep it apart from the others:
 * its number, by which it takes its own tests and ports, the file of how long tests take, by which all parts are
 * dealt them alike, its share of the threads, and no writing of the list of assets, which all would replace.
 */
const testChoice = ({ dealtSeconds }: ProjectLayout, { prefixes, testPart }: TestChoice) => {
  return Option.match(testPart, {
    onNone: () => {
      return [`-ExecCmds=Automation RunTests ${testsMatched(prefixes)}; SoftQuit`];
    },
    onSome: ({ part, parts, threads }) => {
      return [`-ExecCmds=${Array.join(['Perihelion.RunTestPart', `${parts}`, ...prefixes], ' ')}`, `-TestPart=${part}`, `-TestSeconds=${dealtSeconds}`, `-corelimit=${threads}`, '-NoAssetRegistryCacheWrite'];
    },
  });
};

/**
 * What a run of the tests, or a part of them, is called in a message, and the folder of its report.
 */
const partNames = (stage: ProjectLayout, testPart: Option.Option<TestPart>) => {
  return Option.match(testPart, {
    onNone: () => {
      return {
        report: stage.automationReport,
        title: 'The Automation tests',
      };
    },
    onSome: (own) => {
      return {
        report: partReportOf(stage, own),
        title: `The Automation tests, part ${own.part + 1} of ${own.parts}`,
      };
    },
  });
};

/**
 * The project's Automation tests (every test named `Perihelion.*`, or those under some name prefixes), or
 * one part of them that runs beside the others, headless and without rendering, writing their report as
 * `index.json` in the stage's report folder, a part in a folder of its own there, and quitting once
 * they ran. The engine's exit code says nothing about the tests on a Mac, where an exit requested
 * with a code ends the process with 0, so the report is the verdict.
 */
export const testRun = (engine: UnrealEngine, stage: ProjectLayout, choice: TestChoice): UnattendedRun => {
  const { report, title } = partNames(stage, choice.testPart);

  return unattendedRun(stage, {
    args: ['-AgentMode', '-nullrhi', ...testChoice(stage, choice), `-ReportExportPath=${report}`, DEVICE_WAIT],
    clears: [report],
    command: engine.editorCommandLine,
    title,
  });
};

/**
 * The engine's commandlet that compiles the global shaders, its own and the project's, for this
 * system (`CookGlobalShaderCommandlet.cpp`), headless and in agent mode, into the stage's folder of
 * cooked shaders. It is given the null renderer by name, so nothing hangs on the engine's choice
 * of one for a commandlet, and none of the switches that deploy or reload shaders on a device.
 */
export const globalShadersRun = (engine: UnrealEngine, stage: ProjectLayout): UnattendedRun => {
  return unattendedRun(stage, {
    args: ['-run=CookGlobalShaders', `-platform=${engine.platform.name}`, '-AgentMode', '-nullrhi'],
    clears: [stage.cookedShaders],
    command: engine.editorCommandLine,
    title: 'The global shaders',
  });
};

/**
 * The editor with the project open, serving Epic's MCP server on its port for agents.
 */
export const editorRun = (engine: UnrealEngine, stage: ProjectLayout): AttendedRun => {
  return {
    args: [stage.project, ...ENGINE_SWITCHES, ...EDITOR_MCP_SWITCHES],
    clears: [],
    command: engine.editor,
    cwd: stage.root,
    deadline: Duration.infinity,
    environment: INHERITED,
    kind: 'attended',
    title: 'The editor',
  };
};

/**
 * The engine's MCP client, waiting until the editor's MCP server
 * answers: it fails once the wait is over without an answer.
 */
export const mcpWaitRun = (engine: UnrealEngine, stage: ProjectLayout): ToolRun => {
  return {
    args: ['-I', engine.mcpClient, 'wait', '--port', `${EDITOR_MCP_PORT}`, '--seconds', `${Duration.toSeconds(EDITOR_MCP_WAIT)}`],
    clears: [],
    command: engine.python,
    cwd: stage.root,
    deadline: Duration.infinity,
    environment: INHERITED,
    kind: 'tool',
    title: 'The wait for the MCP server',
  };
};

/**
 * The engine's MCP client, listing the editor's tools and, where a call is given, calling one tool
 * with its arguments (JSON text) and writing the record of the call, with what it answered, as
 * `mcp.json` into the project's MCP record folder (the client prints only whether the call passed).
 */
export const mcpListRun = (engine: UnrealEngine, stage: ProjectLayout, call: Option.Option<McpCall>): ToolRun => {
  const callSwitches = Option.match(call, {
    onNone: Function.constant<readonly string[]>([]),
    onSome: ({ arguments: json, tool }) => {
      return ['--call', tool, '--arguments', json, '--out', stage.mcpRecord];
    },
  });

  return {
    args: ['-I', engine.mcpClient, 'live', '--port', `${EDITOR_MCP_PORT}`, ...callSwitches],
    clears: Option.toArray(Option.as(call, stage.mcpRecord)),
    command: engine.python,
    cwd: stage.root,
    deadline: Duration.infinity,
    environment: INHERITED,
    kind: 'tool',
    title: 'The MCP client',
  };
};

/**
 * What a run of the game for a person is made from: how it starts, and the size of its window.
 */
interface GameRequest extends GameStart {
  readonly resolution: Resolution;
  /**
   * What tells the stage where its files are served, nothing where none are.
   */
  readonly variables: EngineRun['environment'];
}

/**
 * The game in a window of the given resolution, with the Remote Control servers started,
 * which outside the editor start only for `-RCWebControlEnable`, and the switches of how it
 * starts. `-gpulockstep` has Metal keep one picture on its way in place of three, so that a
 * strobe hit comes with its beat (`Config/Mac/MacEngine.ini`); Vulkan does not read it.
 */
export const gameRun = (engine: UnrealEngine, stage: ProjectLayout, request: GameRequest): AttendedRun => {
  return {
    args: [stage.project, ...OFFLINE_SWITCHES, '-game', '-windowed', ...resolutionSwitches(request.resolution), '-RCWebControlEnable', '-gpulockstep', ...gameSwitches(request)],
    clears: [],
    command: engine.editor,
    cwd: stage.root,
    deadline: Duration.infinity,
    environment: Struct.assign(NO_SDK_CHECK, request.variables),
    kind: 'attended',
    title: 'The game',
  };
};

/**
 * The game in agent mode, capturing one settled frame as `Saved/Agent/<name>.png` (with its
 * `.json`) and, where asked, frame times as `Saved/Agent/<name>.perf.json`, whose profile goes into
 * the profiles folder, then quitting. A sequence's frames go into `Saved/Agent/<name>.frames`.
 */
export const captureRun = (engine: UnrealEngine, stage: ProjectLayout, request: CaptureRequest): UnattendedRun => {
  const captured = Array.map([...captureFiles(request), sequenceFolder(request.name)], (file) => {
    return `${stage.captures}/${file}`;
  });

  const profiled = Option.as(request.perfSeconds, `${stage.profiles}/${measuredProfile(request.name)}`);

  return unattendedRun(stage, {
    args: ['-game', '-windowed', ...resolutionSwitches(request.resolution), ...loadedSwitches(request), ...placementSwitches(capturePlacement(request)), '-AgentMode', ...captureSwitches(request, stage.captures)],
    clears: Array.appendAll(captured, Option.toArray(profiled)),
    command: engine.editor,
    title: 'The capture',
  });
};

/**
 * What a run of the game by console commands is made from: the commands, which
 * end it too, where it places the stage and the size of its window.
 */
interface GameCommands {
  readonly commands: readonly string[];
  readonly placement: StagePlacement;
  readonly resolution: Resolution;
}

/**
 * The arguments of a run of the game in agent mode by console commands
 * that quit once they are done, with switches of the engine's beside them.
 */
const commandedArgs = ({ commands, placement, resolution }: GameCommands, switches: readonly string[]) => {
  return ['-game', '-windowed', ...resolutionSwitches(resolution), ...placementSwitches(placement), '-AgentMode', ...switches, `-ExecCmds=${Array.join(commands, ',')}`];
};

/**
 * A run of the game by console commands whose log is all it leaves, and what it is called.
 */
interface CommandedRun extends GameCommands {
  readonly title: string;
}

/**
 * The game in agent mode, running console commands that quit once they are done.
 */
export const commandedRun = (engine: UnrealEngine, stage: ProjectLayout, run: CommandedRun): UnattendedRun => {
  return unattendedRun(stage, {
    args: commandedArgs(run, []),
    clears: [],
    command: engine.editor,
    title: run.title,
  });
};

/**
 * A run of the game by console commands that take pictures, and the files they have the engine write.
 */
interface SittingRun extends GameCommands {
  readonly files: readonly string[];
}

/**
 * The game in agent mode, taking pictures by console commands that quit once they are done, with the Remote Control
 * servers started, which outside the editor start only for `-RCWebControlEnable`, and without the flash warning
 * (`-PerihelionWarned`), which would stand over every picture.
 */
export const sittingRun = (engine: UnrealEngine, stage: ProjectLayout, run: SittingRun): UnattendedRun => {
  return unattendedRun(stage, {
    args: commandedArgs(run, ['-RCWebControlEnable', '-PerihelionWarned']),
    clears: Array.map(run.files, (file) => {
      return `${stage.captures}/${file}`;
    }),
    command: engine.editor,
    title: 'The sitting',
  });
};

/**
 * A run of the game by console commands that profile it, and the file they have the engine write the profile to.
 */
interface BenchRun extends GameCommands {
  readonly profile: string;
}

/**
 * The game in agent mode, running console commands that profile it into the project's profiles folder with the time of
 * every GPU pass (`-csvGpuStats`), alternate its variants and quit once they are done.
 */
export const benchRun = (engine: UnrealEngine, stage: ProjectLayout, run: BenchRun): UnattendedRun => {
  return unattendedRun(stage, {
    args: commandedArgs(run, ['-csvGpuStats']),
    clears: [run.profile],
    command: engine.editor,
    title: 'The bench',
  });
};
