import { NodeRuntime } from '@effect/platform-node';
import { packager } from '@electron/packager';
import { Array, Console, Effect } from 'effect';
import electron from 'electron/package.json' with { type: 'json' };

import { packageOptions } from '#src/app/lib/package-options.ts';
import { crashOnRejection } from '#src/shared/lib/crash-on-rejection.ts';

/**
 * The Launcher's folder, two above this module's.
 */
const LAUNCHER_FOLDER = `${import.meta.dirname}/../..`;

/**
 * Makes the app people download from the Launcher's build, and prints where it is.
 */
const program = Effect.gen(function* () {
  const folders = yield* crashOnRejection(() => {
    return packager(packageOptions(LAUNCHER_FOLDER, electron.version));
  });

  yield* Console.log(Array.join(folders, '\n'));
});

NodeRuntime.runMain(program);
