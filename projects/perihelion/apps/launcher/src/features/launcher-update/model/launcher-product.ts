import { macAppProduct } from '@microeinhundert/updates';

/**
 * What the Launcher's app and its program are called.
 */
export const LAUNCHER_NAME = 'Perihelion';

/**
 * The Launcher itself, as a product that has Versions. The app is packaged under the
 * same identifier, on which what the Mac keeps for a person hangs: it never changes.
 */
export const LAUNCHER = macAppProduct({
  identifier: 'com.microeinhundert.perihelion',
  name: LAUNCHER_NAME,
});
