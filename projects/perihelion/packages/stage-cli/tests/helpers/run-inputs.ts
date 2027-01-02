import { Option } from 'effect';

import type { CaptureRequest } from '#src/features/captures/model/capture-request.ts';
import type { ProjectLayout } from '#src/shared/model/project-layout.ts';

/**
 * The switches that keep one run of the editor binary off the internet, as the engine reads them: the editor's
 * usage data (`UAnalyticsPrivacySettings::bSendUsageData`, read by `UEditorEngine::AreEditorAnalyticsEnabled`), the
 * reports of a crash or an ensure nobody is asked about (`UCrashReportsPrivacySettings::bSendUnattendedBugReports`,
 * read by `FMacCrashContext::GenerateInfoAndLaunchCrashReporter`), the Fab plugin's sign-in through the EOS SDK,
 * and the home panel's check of the connection.
 */
export const OFFLINE = [
  '-ini:EditorSettings:[/Script/UnrealEd.AnalyticsPrivacySettings]:bSendUsageData=False',
  '-ini:EditorSettings:[/Script/UnrealEd.CrashReportsPrivacySettings]:bSendUnattendedBugReports=False',
  '-DisablePlugins=Fab',
  '-ini:Engine:[ConsoleVariables]:HomeScreen.EnableHomeScreen=0',
];

/**
 * A stage project at a fixed folder, for the run builders, which read no file.
 */
export const STAGE: ProjectLayout = {
  automationReport: '/stage/Saved/Automation/Report',
  buildFiles: '/stage/Intermediate/Build',
  captures: '/stage/Saved/Agent',
  content: '/stage/Content',
  cookedShaders: '/stage/Saved/CookGlobalShaders',
  dealtSeconds: '/stage/Saved/Automation/DealtSeconds.json',
  editorModules: '/stage/Binaries/Mac/UnrealEditor.modules',
  engineLine: '/stage/Saved/EngineLine',
  firstRunContent: '/stage/Saved/Generator/FirstRun',
  lintDatabase: '/stage/Intermediate/Lint',
  mcpRecord: '/stage/Saved/Mcp',
  profiles: '/stage/Saved/Profiling/CSV',
  project: '/stage/Perihelion.uproject',
  rememberedSeconds: '/stage/Saved/TestSeconds.json',
  root: '/stage',
  runFiles: '/stage/Saved/Logs/Runs',
  savedList: '/stage/Saved/Generated.txt',
  shaders: '/stage/Shaders',
  sources: '/stage/Source',
};

/**
 * The resolution of the larger comparison.
 */
export const QHD = {
  height: 1440,
  width: 2560,
};

/**
 * A capture of the map's own view as the Score plays, at the larger
 * comparison's resolution, settled for the engine's own 30 frames.
 */
export const FRONT: CaptureRequest = {
  areFlashesSoftened: false,
  camera: Option.none(),
  frames: 30,
  isPlaying: false,
  name: 'front',
  opening: Option.none(),
  perfSeconds: Option.none(),
  resolution: QHD,
  score: Option.none(),
  seconds: Option.none(),
  sequence: Option.none(),
  settings: [],
  view: 'floor',
  viewName: Option.none(),
  warning: Option.none(),
};
