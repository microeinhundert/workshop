import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Effect, Exit } from 'effect';

import { GitCommandFailed } from '#src/shared/model/git-failures.ts';
import { checkedFiles, checkIn, messageOf, patchChangeset, pullRequest } from '#tests/helpers/checked-repository.ts';

/**
 * Where the widgets package holds its manifest.
 */
const MANIFEST = 'packages/widgets/package.json';

/**
 * Where the widgets package ships a workflow.
 */
const WORKFLOW = 'packages/widgets/workflows/ship.yml';

/**
 * The widgets package's manifest with the given version of its dependency and the given script.
 */
const manifestWith = (version: string, script = 'vp pack') => {
  return {
    dependencies: {
      '@acme/bolts': version,
    },
    name: '@acme/widgets',
    repository: 'git+https://github.com/acme/widgets.git',
    scripts: {
      build: script,
    },
    version: '1.0.0',
  };
};

/**
 * The workflow the widgets package ships, with the given version of its action and the given command.
 */
const workflowWith = (version: string, command = 'npm test') => {
  return `${unindent`
    name: Ship
    on: push
    jobs:
      ship:
        runs-on: ubuntu-latest
        steps:
          - uses: acme/checkout@${version}
          - run: ${command}
  `}\n`;
};

/**
 * The repository before the pull request: widgets with a dependency and a shipped workflow.
 */
const baseFiles = checkedFiles({
  [MANIFEST]: manifestWith('3.1.0'),
  [WORKFLOW]: workflowWith('v4.0.0'),
});

layer(NodeServices.layer)('Repository check of dependency updates', (it) => {
  it.effect('passes a pull request that only raises versions of dependencies and actions, with no changeset pending', () => {
    return Effect.gen(function* () {
      const base = yield* baseFiles;

      const pull = yield* pullRequest(base, {
        [MANIFEST]: manifestWith('3.2.0'),
        [WORKFLOW]: workflowWith('v4.1.0'),
      });

      const exit = yield* checkIn(pull);

      assert.isTrue(Exit.isSuccess(exit), messageOf(exit));
    });
  });

  it.effect('names only the file that needs the changeset where another change comes with dependency updates', () => {
    return Effect.gen(function* () {
      const base = yield* baseFiles;

      const pull = yield* pullRequest(base, {
        [MANIFEST]: manifestWith('3.2.0'),
        'packages/widgets/src/index.ts': 'export const widget = 2;\n',
        [WORKFLOW]: workflowWith('v4.1.0'),
      });

      const exit = yield* checkIn(pull);

      assert.include(messageOf(exit), '`@acme/widgets` of the Project `widgets` changed with no changeset covering it (packages/widgets/src/index.ts)');
    });
  });

  it.effect('fails a manifest and a workflow that change more than versions, naming both', () => {
    return Effect.gen(function* () {
      const base = yield* baseFiles;

      const pull = yield* pullRequest(base, {
        [MANIFEST]: manifestWith('3.2.0', 'vp pack --minify'),
        [WORKFLOW]: workflowWith('v4.1.0', 'npm run check'),
      });

      const exit = yield* checkIn(pull);

      assert.include(messageOf(exit), `(${MANIFEST}, ${WORKFLOW})`);
    });
  });

  it.effect('fails a manifest that drops its dependency, an added workflow and a deleted one', () => {
    return Effect.gen(function* () {
      const base = yield* baseFiles;

      const pull = yield* pullRequest(
        base,
        {
          [MANIFEST]: '{ "name": "@acme/widgets", "repository": "git+https://github.com/acme/widgets.git", "version": "1.0.0" }\n',
          'packages/widgets/workflows/sail.yml': workflowWith('v4.1.0'),
        },
        [WORKFLOW],
      );

      const exit = yield* checkIn(pull);

      assert.include(messageOf(exit), `(${MANIFEST}, ${WORKFLOW}, packages/widgets/workflows/sail.yml)`);
    });
  });

  it.effect('takes a changeset written by hand for a dependency update, which then releases it', () => {
    return Effect.gen(function* () {
      const base = yield* baseFiles;

      const pull = yield* pullRequest(base, {
        '.changeset/brave-cats.md': patchChangeset('@acme/widgets'),
        [MANIFEST]: manifestWith('3.2.0'),
      });

      const exit = yield* checkIn(pull);

      assert.isTrue(Exit.isSuccess(exit), messageOf(exit));
    });
  });

  it.effect("fails rather than passes where git cannot read a changed workflow's text", () => {
    return Effect.gen(function* () {
      const base = yield* baseFiles;

      const pull = yield* pullRequest(base, {
        [WORKFLOW]: workflowWith('v4.1.0'),
      });

      const exit = yield* checkIn(pull, {
        overrides: {
          git: {
            fileAt: () => {
              return Effect.fail(
                GitCommandFailed.make({
                  fix: 'Check out the full history.',
                  message: `git could not read ${WORKFLOW}.`,
                }),
              );
            },
          },
        },
      });

      assert.include(messageOf(exit), `git could not read ${WORKFLOW}.`);
    });
  });
});
