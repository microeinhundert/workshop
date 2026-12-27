import { Config, Effect } from 'effect';

import { launcherRouterConfig } from '#src/app/vite/launcher-build.ts';

/**
 * The variable that names the folder a Launcher of the tests is built into.
 */
export const BUILD_FOLDER = 'LAUNCHER_BUILD_FOLDER';

/**
 * How a Launcher of the tests is built: into the folder a test names, which is its own, so that two runs side by side
 * never open what the other one is writing, or else into `dist/` beside its main module.
 */
export const testRouterConfig = () => {
  const folder = Config.String(BUILD_FOLDER).pipe(Config.withDefault('dist'), Effect.runSync);

  return launcherRouterConfig(folder);
};
