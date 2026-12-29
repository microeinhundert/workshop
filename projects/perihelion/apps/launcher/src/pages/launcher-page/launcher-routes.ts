import { effectRoutes } from '@microeinhundert/effect-router';

import type { Announcements } from '#src/features/announcement/model/announcements.ts';
import type { StageInstall } from '#src/features/install/model/stage-install.ts';
import type { LauncherUpdate } from '#src/features/launcher-update/model/launcher-update.ts';
import type { ThisLauncher } from '#src/features/launcher-update/model/this-launcher.ts';
import type { OpeningSetting } from '#src/features/opening/model/opening-setting.ts';
import type { StageControl } from '#src/features/playback/model/stage-control.ts';
import type { Reports } from '#src/features/reports/model/reports.ts';

/**
 * The services that do the Launcher's work: they install and run the Stage, open its Show, and keep the Launcher
 * current.
 */
export type WorkServices = Announcements | LauncherUpdate | OpeningSetting | StageControl | StageInstall;

/**
 * The services the Launcher's routes run with.
 */
type LauncherServices = Reports | ThisLauncher | WorkServices;

/**
 * What makes the Launcher's routes Effects.
 */
export const routes = effectRoutes<LauncherServices>();
