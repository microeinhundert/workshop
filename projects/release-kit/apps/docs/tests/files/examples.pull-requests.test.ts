import { NodeServices } from '@effect/platform-node';
import { layer } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { Effect, Struct } from 'effect';

import { branchWith, exampleText, manifest } from '#tests/helpers/example-repository.ts';
import { widgetsAt } from '#tests/helpers/example-world.ts';
import { registryAnswers, tagAnswer } from '#tests/helpers/release-answers.ts';
import { assertPullRequest, type ShownPullRequest } from '#tests/helpers/shown-example.ts';
import { allAnswers, CHANGESET, COMMAND_TIMEOUT, FIRST_CONFIG, NOTHING_STAGED, OPENS_PULL_REQUEST, pushToOrigin, releaseOf, WIDGETS } from '#tests/helpers/widgets-world.ts';

/**
 * Where the second Project of the examples has its configuration.
 */
const CLI_CONFIG = 'packages/widgets-cli/release.config.ts';

/**
 * `@acme/widgets-cli`, which has the library among its dependencies.
 */
const CLI = {
  'packages/widgets-cli/package.json': manifest('@acme/widgets-cli', '0.8.0', {
    dependencies: {
      [WIDGETS]: '^1.0.0',
    },
  }),
};

/**
 * The pull requests release-kit opens for `@acme/widgets`.
 */
const PULL_REQUESTS: readonly ShownPullRequest[] = [
  {
    before: pushToOrigin,
    config: FIRST_CONFIG,
    file: 'first-release/release-pull-request.txt',
    title: 'chore(release): widgets: @acme/widgets 1.4.0',
    world: {
      answers: () => {
        return OPENS_PULL_REQUEST;
      },
      files: CHANGESET,
    },
  },
  {
    before: pushToOrigin,
    config: 'concepts/prerelease.config.ts',
    file: 'concepts/prerelease-pull-request.txt',
    title: 'chore(release): widgets (next): @acme/widgets 2.0.0-next.0',
    world: {
      answers: () => {
        return allAnswers(
          OPENS_PULL_REQUEST,
          registryAnswers(['1.4.0'], {
            latest: '1.4.0',
          }),
        );
      },
      files: Struct.assign(widgetsAt('1.4.0'), {
        '.changeset/new-names.md': "---\n'@acme/widgets': major\n---\n\nEvery size has a new name.\n",
      }),
      npm: NOTHING_STAGED,
    },
  },
];

layer(NodeServices.layer)('The release pull requests the guides show', (it) => {
  it.effect.each(PULL_REQUESTS)('$file is what release-kit opens', assertPullRequest, COMMAND_TIMEOUT);

  it.effect(
    'a follow-on release opens a pull request of its own',
    () => {
      return Effect.gen(function* () {
        const library = yield* exampleText(FIRST_CONFIG);

        yield* assertPullRequest({
          before: Effect.fnUntraced(function* (root) {
            yield* git(root, ['tag', '@acme/widgets-cli@0.8.0']);
            yield* branchWith(root, {
              'packages/widgets/index.js': "export const SIZES = ['small', 'large'];\n",
            });
            yield* git(root, ['tag', '@acme/widgets@1.4.0']);
            yield* pushToOrigin(root);
          }),
          config: 'concepts/follow-on.config.ts',
          configFile: CLI_CONFIG,
          file: 'concepts/follow-on-pull-request.txt',
          title: 'chore(release): widgets-cli (follow-on only): @acme/widgets-cli 0.8.1',
          world: {
            answers: (commit) => {
              return allAnswers(
                OPENS_PULL_REQUEST,
                tagAnswer('@acme/widgets-cli@0.8.0', commit),
                tagAnswer('@acme/widgets@1.4.0', commit),
                registryAnswers(['1.4.0'], {
                  latest: '1.4.0',
                }),
                {
                  'GET /releases': [releaseOf('1.4.0', 2)],
                },
              );
            },
            files: {
              ...CLI,
              ...widgetsAt('1.4.0'),
              'packages/widgets/release.config.ts': library,
            },
            npm: {
              ...NOTHING_STAGED,
              'stage list @acme/widgets-cli --json': {
                stdout: '[]',
              },
            },
          },
        });
      });
    },
    COMMAND_TIMEOUT,
  );
});
