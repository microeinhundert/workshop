import { appSigningFlags, appSigningHandler } from '@microeinhundert/updates/signing';
import { Command } from 'effect/cli';

import { LAUNCHER } from '#src/features/launcher-update/model/launcher-product.ts';

/**
 * `sign-launcher-version`: adds one packaged Launcher to the Launcher's own signed Version list.
 */
export const signLauncherVersionCommand = Command.make('sign-launcher-version', appSigningFlags('Launcher'), appSigningHandler(LAUNCHER)).pipe(
  Command.withDescription(
    "Add one packaged Launcher to the Launcher's own signed Version list and keep every other Version in it. Its sizes, hash and code hash are read off the archive, which is unpacked once to prove that the seal of the app holds and that the app is the Version that is named",
  ),
);
