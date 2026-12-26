import { String } from 'effect';

/**
 * The scheme the Launcher's page is served under, inside the app alone.
 */
export const LAUNCHER_SCHEME = 'launcher';

/**
 * The host of the page's address.
 */
export const LAUNCHER_HOST = 'app';

/**
 * The start of every address of the Launcher's own.
 */
const LAUNCHER_ORIGIN = `${LAUNCHER_SCHEME}://${LAUNCHER_HOST}`;

/**
 * The address of the Launcher's page.
 */
export const LAUNCHER_PAGE = `${LAUNCHER_ORIGIN}/`;

/**
 * Whether an address is one of the Launcher's own. It is compared as text, since Node gives an address of a scheme it
 * does not know no origin of its own.
 */
export const isLauncherAddress = String.startsWith(LAUNCHER_PAGE);
