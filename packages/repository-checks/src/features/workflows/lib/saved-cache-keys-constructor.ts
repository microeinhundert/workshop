import { checkConstructor, type Finding, NoOptionsSchema } from '@microeinhundert/workspace-checks';
import { Array, Effect } from 'effect';

import { repositoryWorkflowsAndActions } from '#src/features/workflows/lib/repository-workflows.ts';
import { unsavedCacheKeys } from '#src/features/workflows/lib/saved-cache-keys.ts';

/**
 * Builds the `saved-cache-keys` Check: every `key:` an `actions/cache/restore` step asks for is one some
 * `actions/cache/save` step writes, and every `restore-keys:` line a prefix of one, since a restore nothing saves
 * always misses without a message. It reads the cache steps of the repository's composite actions too, beside the
 * workflows' jobs.
 */
export const SAVED_CACHE_KEYS_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        return Effect.map(repositoryWorkflowsAndActions(context.root), (workflows) => {
          return Array.map(unsavedCacheKeys(workflows), (unsaved): Finding => {
            return {
              fix: 'Save the key in an `actions/cache/save` step of the workflows, or restore a key one of them saves.',
              message: `${unsaved} is restored, but no \`actions/cache/save\` step of any workflow saves it, so the restore always misses.`,
              subject: unsaved,
            };
          });
        });
      },
    };
  },
  name: 'saved-cache-keys',
  options: NoOptionsSchema,
});
