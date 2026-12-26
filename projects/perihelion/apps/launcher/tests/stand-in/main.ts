import { Config, Function } from 'effect';

import { openLauncher } from '#src/app/lib/open-launcher.ts';
import { standInServices } from '#tests/stand-in/stand-in-services.ts';

/**
 * The Launcher with stand-ins for the Stage and for its download, for tests and pictures: the same page, routes and
 * window, built from this folder into a build of its own, so nothing here reaches the Launcher people download. A test
 * names a folder of its own (`STAND_IN_FOLDER`), since one Launcher runs at a time in each.
 */
openLauncher({
  folder: Config.String('STAND_IN_FOLDER').pipe(Config.withDefault('Perihelion Stand-in')),
  services: Function.constant(standInServices),
});
