import type { Options } from '@electron/packager';
import { LICENSES_DIRECTORY } from '@microeinhundert/perihelion-typeface';
import { String } from 'effect';

import { LAUNCHER, LAUNCHER_NAME } from '#src/features/launcher-update/model/launcher-product.ts';

/**
 * What an app holds of the Launcher's folder, from that folder: its manifest, which names the main program, its build,
 * and the files of its voice, but for their licences, which lie where people can read them.
 */
const PACKAGED = /^\/(?:package\.json|dist|voice(?!\/licenses))(?:\/|$)/u;

/**
 * The app's icon, in the main program's folder and among the app's resources alike.
 */
const ICON = 'perihelion.icns';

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
 * The versions an app is packaged with: its own, and that of the Electron it is made of.
 */
interface PackagedVersions {
  readonly electron: string;
  /**
   * The Launcher's own, which the app then says of itself and a Version of it is signed as.
   */
  readonly launcher: string;
}

/**
 * How the Launcher in a folder becomes an app for Apple silicon, in `packaged/` of that folder.
 */
export const packageOptions = (launcherFolder: string, versions: PackagedVersions): Options => {
  return {
    appBundleId: LAUNCHER.identifier,
    appCategoryType: 'public.app-category.entertainment',
    appVersion: versions.launcher,
    arch: 'arm64',
    // The app starts only from this archive, and only with the hash the packager writes of it (`electron-fuses.ts`).
    asar: true,
    asarIntegrityDigest: true,
    dir: launcherFolder,
    electronVersion: versions.electron,
    executableName: LAUNCHER_NAME,
    // The packager's own `icon` looks for an icon of Icon Composer too, and warns that there is none.
    extendInfo: {
      CFBundleIconFile: ICON,
    },
    // Outside the app's archive, in `Contents/Resources`: its icon, and the licences of its voice and of its typeface.
    // The packager copies them side by side under their last names, and fails where two have the same.
    extraResource: [`${launcherFolder}/src/app/${ICON}`, `${launcherFolder}/voice/licenses`, LICENSES_DIRECTORY],
    ignore: (path) => {
      // The empty path is the folder itself.
      return String.isNonEmpty(path) && !PACKAGED.test(path);
    },
    name: LAUNCHER_NAME,
    osxSign: SIGNING,
    out: `${launcherFolder}/packaged`,
    overwrite: true,
    platform: 'darwin',
    // The build holds what it needs, so no package goes along.
    prune: false,
  };
};
