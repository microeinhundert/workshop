import { checkConstructor, NoOptionsSchema } from '@microeinhundert/workspace-checks';
import { repositoryAt } from '@microeinhundert/workspaces';
import { Array, Effect, String } from 'effect';

import { repositoryGlobCopyMismatches } from '#src/features/workspace/lib/glob-copies.ts';

/**
 * How to fix any difference: what each copy of the globs holds.
 */
const FIX =
  "Make every copy list exactly the root package.json's `workspaces` globs: a `<glob>/node_modules` cache path in each cache step of .github/actions/install/action.yml, and a `'!<folder>/**'` negation in each of the root scripts fmt:root and fmt:root:check.";

/**
 * Builds the `glob-copies` Check: the install action's cache paths and the root format scripts' negations repeat the
 * root manifest's `workspaces` globs, and it reports each entry a copy lacks or has beyond them, the difference itself
 * as the subject.
 */
export const GLOB_COPIES_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        return Effect.map(Effect.flatMap(repositoryAt(context.root), repositoryGlobCopyMismatches), (mismatches) => {
          return Array.map(mismatches, (mismatch) => {
            return {
              fix: FIX,
              message: `${String.capitalize(mismatch)}.`,
              subject: mismatch,
            };
          });
        });
      },
    };
  },
  name: 'glob-copies',
  options: NoOptionsSchema,
});
