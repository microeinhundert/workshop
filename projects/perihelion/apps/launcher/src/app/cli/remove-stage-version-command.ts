import { removalFlags, removalHandler } from '@microeinhundert/updates/signing';
import { Command } from 'effect/cli';

import { STAGE } from '#src/features/install/model/stage-version.ts';

/**
 * `remove-stage-version`: takes one Version of the Stage off the signed Version list.
 */
export const removeStageVersionCommand = Command.make('remove-stage-version', removalFlags('Stage'), removalHandler(STAGE)).pipe(
  Command.withDescription('Take one Version of the Stage off the signed Version list and sign the others again under the next number. A Launcher that has installed it keeps it'),
);
