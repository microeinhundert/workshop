import { signingFlags, signingHandler } from '@microeinhundert/updates/signing';
import { Command, Flag } from 'effect/cli';

import { STAGE, StageVersion } from '#src/features/install/model/stage-version.ts';

/**
 * `sign-stage-version`: writes the signed Version list for one packaged Stage.
 */
export const signStageVersionCommand = Command.make(
  'sign-stage-version',
  signingFlags('Stage', {
    apiVersion: Flag.Int('api-version').pipe(Flag.withDescription('The version of the Remote Control API the Stage speaks')),
    executable: Flag.String('executable').pipe(Flag.withSchema(StageVersion.fields.executable), Flag.withDescription('The path of the program inside the archive that starts the Stage')),
  }),
  signingHandler(STAGE),
).pipe(Command.withDescription('Write the signed Version list for one packaged Stage. Its size, unpacked size and hash are read off the archive, which is unpacked once to prove that the Launcher can'));
