import { type FuseConfig, FuseState, FuseV1Options, FuseVersion, getCurrentFuseWire } from '@electron/fuses';
import { Effect, String } from 'effect';

/**
 * What stands before the fuses in Electron's program, as Electron documents it.
 */
const SENTINEL = 'dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX';

/**
 * How many fuses the installed `@electron/fuses` knows.
 */
export const KNOWN_FUSES = 9;

/**
 * What every fuse of the app people download is set to.
 */
export const EXPECTED_FUSES: FuseConfig<FuseState> = {
  [FuseV1Options.EnableCookieEncryption]: FuseState.DISABLE,
  [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: FuseState.ENABLE,
  [FuseV1Options.EnableNodeCliInspectArguments]: FuseState.DISABLE,
  [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: FuseState.DISABLE,
  [FuseV1Options.GrantFileProtocolExtraPrivileges]: FuseState.DISABLE,
  [FuseV1Options.LoadBrowserProcessSpecificV8Snapshot]: FuseState.DISABLE,
  [FuseV1Options.OnlyLoadAppFromAsar]: FuseState.ENABLE,
  [FuseV1Options.RunAsNode]: FuseState.DISABLE,
  [FuseV1Options.WasmTrapHandlers]: FuseState.ENABLE,
  version: FuseVersion.V1,
};

/**
 * The text of a program with as many fuses, each of them on, where Electron's own holds them: behind a version and
 * their number, each of one byte. The number is below 128, so that it stays one byte.
 */
export const programText = (count: number) => {
  return `before${SENTINEL}\u0001${String.String.fromCodePoint(count)}${String.repeat('1', count)}after`;
};

/**
 * Reads the fuses of a program back.
 */
export const fusesOf = (program: string) => {
  return Effect.promise(() => {
    return getCurrentFuseWire(program);
  });
};
