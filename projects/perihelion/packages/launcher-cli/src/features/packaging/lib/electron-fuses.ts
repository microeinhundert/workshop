import { flipFuses, type FuseConfig, FuseV1Options, FuseVersion } from '@electron/fuses';
import { thrownError, thrownText } from '@microeinhundert/effect-kit';
import { Effect, Option } from 'effect';

import { FusesRefused } from '#src/features/packaging/model/electron-fuses-failures.ts';

/**
 * What the app people download can no longer be made to do: every switch Electron has in its program, on or off. One
 * that a later Electron adds is refused until it is decided on here.
 */
const LAUNCHER_FUSES: FuseConfig = {
  // The Launcher keeps no cookies, and encrypting them needs the person's Keychain.
  [FuseV1Options.EnableCookieEncryption]: false,
  // The packager writes the hash of the archive into the app, which ends as it reads a changed part of it.
  [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
  [FuseV1Options.EnableNodeCliInspectArguments]: false,
  [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
  // The page is served under a scheme of its own, never from `file://`.
  [FuseV1Options.GrantFileProtocolExtraPrivileges]: false,
  // The app has no snapshot of its own for the main program.
  [FuseV1Options.LoadBrowserProcessSpecificV8Snapshot]: false,
  [FuseV1Options.OnlyLoadAppFromAsar]: true,
  [FuseV1Options.RunAsNode]: false,
  // Only makes WebAssembly faster, with which Node's HTTP client reads the answers of the source.
  [FuseV1Options.WasmTrapHandlers]: true,
  strictlyRequireAllFuses: true,
  version: FuseVersion.V1,
};

/**
 * What the library says of a refusal: the message of its error, or the thrown value as text.
 */
const refusalText = (cause: unknown) => {
  return Option.match(thrownError(cause), {
    onNone: () => {
      return thrownText(cause);
    },
    onSome: ({ message }) => {
      return message;
    },
  });
};

/**
 * Sets the fuses of an Electron, given by the path of its app or its program. It breaks the app's signature, so the app
 * has to be signed after it. Where one cannot be set, none is.
 */
export const setFuses = Effect.fn('setFuses')((electron: string) => {
  return Effect.tryPromise({
    catch: (cause) => {
      return FusesRefused.make({
        cause,
        message: `The fuses of the app could not be set: ${refusalText(cause)}`,
      });
    },
    try: () => {
      return flipFuses(electron, LAUNCHER_FUSES);
    },
  }).pipe(Effect.asVoid);
});
