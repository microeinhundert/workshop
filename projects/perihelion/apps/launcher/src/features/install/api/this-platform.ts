import { StagePlatform } from '#src/features/install/model/stage-release.ts';

/**
 * The kind of machine this program runs on, as the list of versions names it.
 */
export const THIS_PLATFORM = StagePlatform.make(`${globalThis.process.platform}-${globalThis.process.arch}`);
