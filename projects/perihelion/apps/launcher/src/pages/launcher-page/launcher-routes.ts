import { effectRoutes } from '@microeinhundert/effect-router';

import type { StageInstall } from '#src/features/install/model/stage-install.ts';
import type { StageControl } from '#src/features/playback/model/stage-control.ts';

/**
 * The services the Launcher's routes run with.
 */
export type LauncherServices = StageControl | StageInstall;

/**
 * What makes the Launcher's routes Effects.
 */
export const routes = effectRoutes<LauncherServices>();
