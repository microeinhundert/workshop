import { VersionNumber } from '@microeinhundert/updates';
import { Layer, Option } from 'effect';

import { ThisLauncher } from '#src/features/launcher-update/model/this-launcher.ts';

/**
 * A Launcher whose build names no place to download from.
 */
export const PRIVATE_LAUNCHER = ThisLauncher.of({
  source: Option.none(),
  version: VersionNumber.make('0.1.0'),
});

/**
 * The Launcher that runs, whose build names no place to download from.
 */
export const thisLauncherLayer = Layer.succeed(ThisLauncher, PRIVATE_LAUNCHER);
