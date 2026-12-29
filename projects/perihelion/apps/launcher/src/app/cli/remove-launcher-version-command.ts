import { removalFlags, removalHandler } from '@microeinhundert/updates/signing';
import { Command } from 'effect/cli';

import { LAUNCHER } from '#src/features/launcher-update/model/launcher-product.ts';

/**
 * `remove-launcher-version`: takes one Version of the Launcher off its own signed Version list.
 */
export const removeLauncherVersionCommand = Command.make('remove-launcher-version', removalFlags('Launcher'), removalHandler(LAUNCHER)).pipe(
  Command.withDescription("Take one Version of the Launcher off the Launcher's own signed Version list and sign the others again under the next number. Whoever has installed it keeps it"),
);
