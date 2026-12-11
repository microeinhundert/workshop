import { type PathBase, resolveDeclaredPath } from '@microeinhundert/kit-foundation';
import { Effect, pipe, String } from 'effect';

import { allowFilePath } from '#src/features/config/lib/policy-override.ts';

/**
 * The prefix that names a file in the home folder.
 */
const HOME_PREFIX = '~/';

/**
 * The absolute path a configuration declares: `~/` names the home folder, and every other path resolves as the kits
 * resolve a declared path (`resolveDeclaredPath`): one that starts with `./` or `../` against the folder of the
 * configuration file that declares it (a central configuration's own folder, not the local one's), an absolute path
 * stays, and any other against the fallback folder.
 */
export const declaredPath = Effect.fnUntraced(function* (file: string, base: PathBase) {
  if (pipe(file, String.startsWith(HOME_PREFIX))) {
    return yield* allowFilePath(file);
  }

  return yield* resolveDeclaredPath(file, base);
});
