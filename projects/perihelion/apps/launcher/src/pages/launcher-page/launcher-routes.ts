import { effectRoutes } from '@microeinhundert/effect-router';

import type { StageInstall } from '#src/features/install/model/stage-install.ts';
import type { ThisLauncher } from '#src/features/launcher-update/model/this-launcher.ts';
import type { StageControl } from '#src/features/playback/model/stage-control.ts';
import type { Reports } from '#src/features/reports/model/reports.ts';

/**
 * The services that install and run the Stage.
 */
export type StageServices = StageControl | StageInstall;

/**
 * The services the Launcher's routes run with.
 */
type LauncherServices = Reports | StageServices | ThisLauncher;

/**
 * What makes the Launcher's routes Effects.
 */
export const routes = effectRoutes<LauncherServices>();
