import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Exit } from 'effect';

import { checkedFiles, checkIn, GADGETS_PROJECT, messageOf, patchChangeset, pullRequest, WIDGETS_PROJECT } from '#tests/helpers/checked-repository.ts';

layer(NodeServices.layer)('Repository check of target inputs', (it) => {
  it.effect('requires a changeset for a bundled development dependency until the target is covered', () => {
    return Effect.gen(function* () {
      const files = yield* checkedFiles({}, WIDGETS_PROJECT, {
        ...GADGETS_PROJECT,
        targets: [
          {
            bundles: ['@acme/tester'],
            kind: 'npm',
            workspace: '@acme/gadgets',
          },
        ],
      });

      const changes = {
        'packages/tester/index.ts': 'export const test = 2;\n',
      };

      const uncoveredPull = yield* pullRequest(files, changes);

      const coveredPull = yield* pullRequest(files, {
        ...changes,
        '.changeset/calm-dogs.md': patchChangeset('@acme/gadgets'),
      });

      const uncovered = yield* checkIn(uncoveredPull);
      const covered = yield* checkIn(coveredPull);

      assert.include(messageOf(uncovered), '`@acme/gadgets` of the Project `gadgets` changed with no changeset covering it (packages/tester/index.ts)');
      assert.isTrue(Exit.isSuccess(covered), messageOf(covered));
    });
  });

  it.effect('requires a changeset for a change to what a files target releases', () => {
    return Effect.gen(function* () {
      const files = yield* checkedFiles({}, WIDGETS_PROJECT, {
        ...GADGETS_PROJECT,
        lanes: {
          prod: {
            approval: false,
            source: 'release',
          },
        },
        targets: [
          {
            files: [
              {
                file: 'src/index.ts',
                name: 'index.ts',
              },
            ],
            kind: 'files',
            workspace: '@acme/gadgets',
          },
        ],
      });

      const changes = {
        'packages/gadgets/src/index.ts': 'export const gadget = 2;\n',
      };

      const uncoveredPull = yield* pullRequest(files, changes);

      const coveredPull = yield* pullRequest(files, {
        ...changes,
        '.changeset/calm-dogs.md': patchChangeset('@acme/gadgets'),
      });

      const uncovered = yield* checkIn(uncoveredPull);
      const covered = yield* checkIn(coveredPull);

      assert.include(messageOf(uncovered), '`@acme/gadgets` of the Project `gadgets` changed with no changeset covering it (packages/gadgets/src/index.ts)');
      assert.isTrue(Exit.isSuccess(covered), messageOf(covered));
    });
  });

  it.effect('names a followed target that does not feed the follower even when no files changed', () => {
    return Effect.gen(function* () {
      const files = yield* checkedFiles(
        {},
        {
          ...WIDGETS_PROJECT,
          targets: [
            {
              follows: ['@acme/gadgets'],
              kind: 'npm',
              workspace: '@acme/widgets',
            },
          ],
        },
      );

      const pull = yield* pullRequest(files, {});
      const exit = yield* checkIn(pull);

      assert.include(messageOf(exit), '`@acme/widgets` follows `@acme/gadgets`, which does not feed it');
    });
  });
});
