import { assert, describe, it } from '@effect/vitest';

import { unsavedCacheKeys } from '#src/features/workflows/lib/saved-cache-keys.ts';
import type { NamedWorkflow, WorkflowStep } from '#src/features/workflows/model/workflow.ts';

/**
 * A commit, as a pinned reference names it.
 */
const COMMIT = '3d3c42e5aac5ba805825da76410c181273ba90b1';

/**
 * A step that saves a cache under the given key.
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
 * A step that restores a cache by the given key, or else by the given prefixes, one per line.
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
              steps: [restore('task-cache-tasks-1', 'task-cache-tasks-'), save('task-cache-tasks-1')],
            },
          },
        },
      ],
      [
        'release.yml',
        {
          jobs: {
            package: {
              steps: [restore('task-cache-tasks-1', 'task-cache-tasks-\ntask-cache-build-\n'), restore('task-cache-site-1', 'task-cache-site-')],
            },
          },
        },
      ],
    ];

    assert.deepStrictEqual(unsavedCacheKeys(workflows), ['release.yml package restore-keys: task-cache-build-', 'release.yml package key: task-cache-site-1', 'release.yml package restore-keys: task-cache-site-']);
  });
});
