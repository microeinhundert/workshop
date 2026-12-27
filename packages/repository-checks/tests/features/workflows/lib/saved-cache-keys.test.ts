import { assert, describe, it } from '@effect/vitest';

import { unsavedCacheKeys } from '#src/features/workflows/lib/saved-cache-keys.ts';
import type { NamedWorkflow, WorkflowStep } from '#src/features/workflows/model/workflow.ts';

/**
 * A commit, as a pinned reference names it.
 */
const COMMIT = '3d3c42e5aac5ba805825da76410c181273ba90b1';

/**
 * A step that saves the Turborepo cache under the given key.
 */
const save = (key: string): WorkflowStep => {
  return {
    uses: `actions/cache/save@${COMMIT}`,
    with: {
      key,
    },
  };
};

/**
 * A step that restores the Turborepo cache by the given key, or else by the given prefixes, one per line.
 */
const restore = (key: string, restoreKeys: string): WorkflowStep => {
  return {
    uses: `actions/cache/restore@${COMMIT}`,
    with: {
      key,
      'restore-keys': restoreKeys,
    },
  };
};

describe('unsavedCacheKeys', () => {
  it('names a restored key no workflow saves and a restore prefix no saved key starts with, across workflows', () => {
    const workflows: readonly NamedWorkflow[] = [
      [
        'ci.yml',
        {
          jobs: {
            tasks: {
              steps: [restore('turbo-tasks-1', 'turbo-tasks-'), save('turbo-tasks-1')],
            },
          },
        },
      ],
      [
        'release.yml',
        {
          jobs: {
            package: {
              steps: [restore('turbo-tasks-1', 'turbo-tasks-\nturbo-build-\n'), restore('turbo-site-1', 'turbo-site-')],
            },
          },
        },
      ],
    ];

    assert.deepStrictEqual(unsavedCacheKeys(workflows), ['release.yml package restore-keys: turbo-build-', 'release.yml package key: turbo-site-1', 'release.yml package restore-keys: turbo-site-']);
  });
});
