import { assert, describe, it } from '@effect/vitest';

import { unpinnedActions } from '#src/features/workflows/lib/pinned-actions.ts';
import type { NamedWorkflow } from '#src/features/workflows/model/workflow.ts';

/**
 * A commit, as a pinned reference names it.
 */
const COMMIT = '3d3c42e5aac5ba805825da76410c181273ba90b1';

/**
 * An image digest, as a pinned Docker reference names it.
 */
const DIGEST = 'b1934ee5f1c509618f2508e6eb47ee0d3520686341fec936f3b79331f9315667';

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
