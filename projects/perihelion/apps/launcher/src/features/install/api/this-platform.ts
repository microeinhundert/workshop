import { Platform } from '#src/features/install/model/version.ts';

/**
 * The kind of machine this program runs on, as the Version list names it.
 */
export const THIS_PLATFORM = Platform.make(`${globalThis.process.platform}-${globalThis.process.arch}`);
