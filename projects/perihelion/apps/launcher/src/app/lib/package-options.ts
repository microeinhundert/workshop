import type { Options } from '@electron/packager';
import { String } from 'effect';

/**
 * What an app holds of the Launcher's folder, from that folder: its manifest, which names the main program, its build,
 * and the files of its voice, but for their licences, which lie where people can read them.
 */
const PACKAGED = /^\/(?:package\.json|dist|voice(?!\/licenses))(?:\/|$)/u;

/**
 * How the app is signed: ad hoc, as the Mac asks of every program for Apple silicon. That names no developer, so
 * Gatekeeper stops a downloaded copy until the person allows it.
 */
const SIGNING: Options['osxSign'] = {
  // Without it the packager only warns of an app it could not sign, and makes it all the same.
  continueOnError: false,
  identity: '-',
  identityValidation: false,
  optionsForFile: () => {
    return {
      // The hardened runtime loads only libraries of the program's own developer, and an ad hoc signature has none.
      hardenedRuntime: false,
    };
  },
};

/**
 * How the Launcher in a folder becomes an app for Apple silicon, in `release/` of that folder.
 */
export const packageOptions = (launcherFolder: string, electronVersion: string): Options => {
  return {
    appBundleId: 'com.microeinhundert.perihelion',
    appCategoryType: 'public.app-category.entertainment',
    arch: 'arm64',
    // The app starts only from this archive, and only with the hash the packager writes of it (`electron-fuses.ts`).
    asar: true,
    asarIntegrityDigest: true,
    dir: launcherFolder,
    electronVersion,
    executableName: 'Perihelion',
    // In `Contents/Resources/licenses` of the app, outside its archive.
    extraResource: `${launcherFolder}/voice/licenses`,
    icon: `${launcherFolder}/src/app/perihelion.icns`,
    ignore: (path) => {
      // The empty path is the folder itself.
      return String.isNonEmpty(path) && !PACKAGED.test(path);
    },
    name: 'Perihelion',
    osxSign: SIGNING,
    out: `${launcherFolder}/release`,
    overwrite: true,
    platform: 'darwin',
    // The build holds what it needs, so no package goes along.
    prune: false,
  };
};
