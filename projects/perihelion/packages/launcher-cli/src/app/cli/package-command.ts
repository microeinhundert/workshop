import { packager } from '@electron/packager';
import { Array, Console, Effect } from 'effect';
import { Command } from 'effect/cli';

import { packageLauncher } from '#src/features/packaging/lib/package-launcher.ts';
import { packedText } from '#src/features/packaging/lib/packed-launcher.ts';
import { launcherProjectIn } from '#src/shared/api/launcher-project.ts';

/**
 * Packages the Launcher of the folder the command runs in, and prints what there is to know of the app and its archive.
 */
const packageHere = Effect.fn('packageHere')(function* () {
  const launcher = yield* launcherProjectIn('.');
  const packed = yield* packageLauncher(packager, launcher);

  yield* Console.log(Array.join(Array.map(packed, packedText), '\n\n'));
});

/**
 * `package`: makes the app and its archive from the Launcher's build and voice.
 */
export const packageCommand = Command.make('package', {}, packageHere).pipe(
  Command.withDescription(
    "Make the app people download, and its archive, in the Launcher's packaged/, from its build in dist/ and its voice in voice/, and print what signing it as a Version needs. The npm script of the same name makes the build and fetches the voice first",
  ),
);
