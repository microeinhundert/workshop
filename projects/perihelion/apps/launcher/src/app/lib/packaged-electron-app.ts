import type { HookFunction, Options } from '@electron/packager';
import { Cause, Effect, Schema } from 'effect';

import { FusesRefused } from '#src/app/lib/electron-fuses-failures.ts';
import { setFuses } from '#src/app/lib/electron-fuses.ts';

/**
 * Makes an app and gives the folders it is in, as `@electron/packager` does.
 */
type Packager = (options: Options) => Promise<readonly string[]>;

/**
 * Whether the packager stopped because the fuses could not be set.
 */
const isFusesRefused = Schema.is(FusesRefused);

/**
 * Has the packager make the app, and sets its fuses as soon as Electron is unpacked, so before the packager signs it.
 * Where they cannot be set, no app is made. Whatever else stops the packager is a defect.
 */
export const packagedApp = Effect.fn('packagedApp')(function* (packager: Packager, options: Options) {
  const services = yield* Effect.context();

  /**
   * Sets the fuses of the Electron unpacked into the folder.
   */
  const setUnpackedFuses: HookFunction = ({ buildPath }) => {
    return Effect.runPromiseWith(services)(setFuses(`${buildPath}/Electron.app`));
  };

  return yield* Effect.tryPromise({
    catch: (cause) => {
      if (isFusesRefused(cause)) {
        return Cause.fail(cause);
      }

      return Cause.die(cause);
    },
    try: () => {
      return packager({
        ...options,
        afterExtract: [setUnpackedFuses],
      });
    },
  }).pipe(Effect.catch(Effect.failCause));
});
