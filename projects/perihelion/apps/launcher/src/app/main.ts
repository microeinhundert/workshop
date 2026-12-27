import { Config, Function } from 'effect';

import { launcherServices } from '#src/app/lib/launcher-services.ts';
import { openLauncher } from '#src/app/lib/open-launcher.ts';

/**
 * The Launcher people download, which Electron starts.
 */
openLauncher({
  folder: Config.succeed('Perihelion'),
  services: Function.constant(launcherServices),
});
