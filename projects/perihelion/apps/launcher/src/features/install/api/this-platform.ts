import { Platform } from '@microeinhundert/updates';

/**
 * The kind of machine this program runs on, as the Version list names it.
 */
export const THIS_PLATFORM = Platform.make(`${globalThis.process.platform}-${globalThis.process.arch}`);
