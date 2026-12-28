import { matchesAnyGlob } from '@microeinhundert/effect-kit';
import { Array, Predicate } from 'effect';

import type { StopCommandOptions } from '#src/features/stop-command/model/stop-command-options.ts';

/**
 * Whether any of the given changed files, relative to the folder the Policy works in, is one the options cover: any
 * file without `whenChanged`.
 */
export const coversAny = (options: StopCommandOptions, files: readonly string[]) => {
  const covered = Predicate.isUndefined(options.whenChanged) ? files : Array.filter(files, matchesAnyGlob(options.whenChanged));

  return Array.isReadonlyArrayNonEmpty(covered);
};
