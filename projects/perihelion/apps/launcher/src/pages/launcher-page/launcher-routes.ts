import { effectRoutes } from '@microeinhundert/effect-router';

import type { Announcements } from '#src/features/announcement/model/announcements.ts';
import type { StageInstall } from '#src/features/install/model/stage-install.ts';
import type { OpeningSetting } from '#src/features/opening/model/opening-setting.ts';
import type { StageControl } from '#src/features/playback/model/stage-control.ts';
import type { Reports } from '#src/features/reports/model/reports.ts';

/**
 * The services that install and run the Stage, and open its Show.
 */
export type StageServices = Announcements | OpeningSetting | StageControl | StageInstall;

/**
 * The services the Launcher's routes run with.
 */
type LauncherServices = Reports | StageServices;

/**
 * What makes the Launcher's routes Effects.
 */
export const routes = effectRoutes<LauncherServices>();
