import { assert, describe, it } from '@effect/vitest';

import { callingJobs, checksMissingFromCi, ungrantedPermissions, unpinnedActions, unsavedCacheKeys } from '#src/features/workflows/lib/workflow-checks.ts';
import type { NamedWorkflow, Workflow, WorkflowStep } from '#src/features/workflows/model/workflow.ts';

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
      path: '.turbo/cache',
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
      path: '.turbo/cache',
      'restore-keys': restoreKeys,
    },
  };
};

/**
 * An image digest, as a pinned Docker reference names it.
 */
const DIGEST = 'b1934ee5f1c509618f2508e6eb47ee0d3520686341fec936f3b79331f9315667';

/**
 * A CI workflow whose one job asks for two scopes and runs two `turbo run` commands and `turbo boundaries`.
 */
const CI: Workflow = {
  jobs: {
    tasks: {
      permissions: {
        contents: 'read',
        issues: 'read',
      },
      steps: [
        {
          run: 'npx turbo run fmt:check lint --concurrency=100%',
        },
        {
          run: 'npx turbo boundaries',
        },
        {
          run: 'npx turbo run test:coverage --concurrency=1 --\n--shard=1/4',
        },
      ],
    },
  },
  permissions: {},
};

describe('Workflow checks', () => {
  describe('unpinnedActions', () => {
    it('names every action, called workflow and image used by a tag or a branch, and passes full commits, local references and digests', () => {
      const workflows: readonly NamedWorkflow[] = [
        [
          'release.yml',
          {
            jobs: {
              build: {
                steps: [
                  {
                    uses: `actions/checkout@${COMMIT}`,
                  },
                  {
                    uses: 'actions/setup-node@v7',
                  },
                  {
                    uses: `actions/cache/restore@${COMMIT}`,
                  },
                  {
                    uses: 'docker://acme/lint:1.0.0',
                  },
                  {
                    uses: `docker://acme/lint:1.0.0@sha256:${DIGEST}`,
                  },
                  {
                    uses: './actions/local',
                  },
                  {
                    run: 'npm ci',
                  },
                ],
              },
              ci: {
                uses: './.github/workflows/ci.yml',
              },
              reused: {
                uses: 'acme/workflows/.github/workflows/release.yml@main',
              },
            },
          },
        ],
      ];

      assert.deepStrictEqual(unpinnedActions(workflows), ['release.yml build: actions/setup-node@v7', 'release.yml build: docker://acme/lint:1.0.0', 'release.yml reused: acme/workflows/.github/workflows/release.yml@main']);
    });
  });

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

  describe('ungrantedPermissions', () => {
    it('names each scope a called workflow’s jobs ask for that a calling job does not grant: `write` covers `read`, and a job without a block grants its workflow’s', () => {
      const workflows: readonly NamedWorkflow[] = [
        ['ci.yml', CI],
        [
          'release.yml',
          {
            jobs: {
              covered: {
                permissions: {
                  contents: 'write',
                  issues: 'read',
                },
                uses: './.github/workflows/ci.yml',
              },
              short: {
                permissions: {
                  contents: 'read',
                },
                uses: './.github/workflows/ci.yml',
              },
            },
          },
        ],
        [
          'site.yml',
          {
            jobs: {
              inherits: {
                uses: './.github/workflows/ci.yml',
              },
              other: {
                uses: './.github/workflows/site-build.yml',
              },
            },
            permissions: {
              contents: 'read',
            },
          },
        ],
      ];

      assert.deepStrictEqual(callingJobs(workflows, 'ci.yml'), ['release.yml covered', 'release.yml short', 'site.yml inherits']);
      assert.deepStrictEqual(ungrantedPermissions(workflows, 'ci.yml'), ['release.yml short: issues: read', 'site.yml inherits: issues: read']);
    });
  });

  describe('checksMissingFromCi', () => {
    it('passes a check script whose tasks CI runs, its tests as `test:coverage` and its boundaries as `turbo boundaries`', () => {
      assert.deepStrictEqual(checksMissingFromCi('turbo run fmt:check lint test --continue=dependencies-successful && turbo boundaries', CI), []);
    });

    it('names each task of the check script, and its boundaries, that no step of CI runs', () => {
      const ci: Workflow = {
        jobs: {
          tasks: {
            steps: [
              {
                run: 'npx turbo run lint',
              },
            ],
          },
        },
      };

      assert.deepStrictEqual(checksMissingFromCi('turbo run fmt:root:check lint test --output-logs=errors-only && turbo boundaries', ci), ['fmt:root:check', 'test:coverage', 'boundaries']);
    });
  });
});
