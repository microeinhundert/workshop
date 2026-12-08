import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Cause, Effect, Exit, Function, Path, Predicate } from 'effect';
import { CliError } from 'effect/cli';

import { repositoryCheck } from '#src/features/check/lib/repository-check.ts';
import { Changesets } from '#src/shared/api/changesets.ts';
import { committedRepository } from '#tests/helpers/changesets-repository.ts';
import { checkedRepository, commitChange, EMPTY_CHANGESET, GADGETS_PROJECT, patchChangeset, WIDGETS_PROJECT } from '#tests/helpers/checked-repository.ts';

/**
 * Runs the check in a folder of the repository against the pull request's base, `main`, with the live Changesets
 * service, and gives its exit.
 */
const checkIn = (folder: string, base = 'main') => {
  return repositoryCheck(folder, base).pipe(Effect.provideServiceEffect(Changesets, Changesets.make), Effect.exit);
};

/**
 * What the command line prints for a failed check (its message and fix), the empty text for a passed one.
 */
const messageOf = <Value, Failure>(exit: Exit.Exit<Value, Failure>) => {
  return Exit.match(exit, {
    onFailure: (cause) => {
      const failure = Cause.squash(cause);

      if (!Predicate.hasProperty(failure, CliError.userMessage)) {
        return String(cause);
      }

      return String(failure[CliError.userMessage]);
    },
    onSuccess: Function.constant(''),
  });
};

/**
 * The problem of an uncovered target, as far as the test names it.
 */
const uncovered = (workspace: string, project: string) => {
  return `\`${workspace}\` of the Project \`${project}\` changed with no changeset covering it`;
};

layer(NodeServices.layer)('Repository check', (it) => {
  it.effect('passes a pull request that changes no feeding workspace, counting every Project and target', () => {
    return Effect.gen(function* () {
      const root = yield* checkedRepository();

      yield* commitChange(root, {
        'README.md': 'The repository.\n',
      });

      const exit = yield* checkIn(root);

      assert.deepStrictEqual(
        exit,
        Exit.succeed({
          projects: 2,
          targets: 2,
        }),
      );
    });
  });

  it.effect("fails a change to a target's workspace without a changeset, naming it and each target it feeds", () => {
    return Effect.gen(function* () {
      const root = yield* checkedRepository();

      yield* commitChange(root, {
        'packages/widgets/src/index.ts': 'export const widget = 2;\n',
      });

      const exit = yield* checkIn(root);
      const message = messageOf(exit);

      assert.include(message, `${uncovered('@acme/gadgets', 'gadgets')} (packages/widgets/src/index.ts)`);
      assert.include(message, `${uncovered('@acme/widgets', 'widgets')} (packages/widgets/src/index.ts)`);
    });
  });

  it.effect('passes once each target fed has a changeset naming it, from any folder of the repository', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* checkedRepository();

      yield* commitChange(root, {
        '.changeset/brave-cats.md': patchChangeset('@acme/widgets'),
        '.changeset/calm-dogs.md': patchChangeset('@acme/gadgets'),
        'packages/widgets/src/index.ts': 'export const widget = 2;\n',
      });

      const exit = yield* checkIn(path.join(root, 'packages/gadgets'));

      assert.isTrue(Exit.isSuccess(exit), messageOf(exit));
    });
  });

  it.effect('passes a change an empty changeset covers', () => {
    return Effect.gen(function* () {
      const root = yield* checkedRepository();

      yield* commitChange(root, {
        '.changeset/quiet-owls.md': EMPTY_CHANGESET,
        'packages/widgets/src/index.ts': 'export const widget = 2;\n',
      });

      const exit = yield* checkIn(root);

      assert.isTrue(Exit.isSuccess(exit), messageOf(exit));
    });
  });

  it.effect("passes changes to files a target's `ignore` globs exclude and to a workspace only `devDependencies` name", () => {
    return Effect.gen(function* () {
      const root = yield* checkedRepository();

      yield* commitChange(root, {
        'packages/tester/index.ts': 'export const test = 2;\n',
        'packages/widgets/tests/index.test.ts': 'export const more = 1;\n',
      });

      const exit = yield* checkIn(root);

      assert.isTrue(Exit.isSuccess(exit), messageOf(exit));
    });
  });

  it.effect('passes what versioning writes on a release pull request: versions, changelogs, consumed changesets', () => {
    return Effect.gen(function* () {
      const root = yield* checkedRepository({
        '.changeset/brave-cats.md': patchChangeset('@acme/widgets'),
        'packages/widgets/CHANGELOG.md': '# @acme/widgets\n\n## 1.0.0\n\n- First release.\n',
      });

      const versioning = {
        'packages/widgets/CHANGELOG.md': unindent`
          # @acme/widgets

          ## 1.0.1

          - A change.

          ## 1.0.0

          - First release.
        `,
        'packages/widgets/package.json': {
          name: '@acme/widgets',
          repository: 'git+https://github.com/acme/widgets.git',
          version: '1.0.1',
        },
      };

      yield* commitChange(root, versioning, ['.changeset/brave-cats.md']);

      const released = yield* checkIn(root);

      assert.isTrue(Exit.isSuccess(released), messageOf(released));
    });
  });

  it.effect('fails a hand edit beside what versioning writes', () => {
    return Effect.gen(function* () {
      const root = yield* checkedRepository({
        '.changeset/brave-cats.md': patchChangeset('@acme/widgets'),
      });

      yield* commitChange(
        root,
        {
          'packages/widgets/package.json': {
            name: '@acme/widgets',
            repository: 'git+https://github.com/acme/widgets.git',
            scripts: {
              build: 'vp pack',
            },
            version: '1.0.1',
          },
        },
        ['.changeset/brave-cats.md'],
      );

      const exit = yield* checkIn(root);
      const message = messageOf(exit);

      assert.include(message, `${uncovered('@acme/widgets', 'widgets')} (packages/widgets/package.json)`);
    });
  });

  it.effect('fails a changeset spanning two Projects, naming it', () => {
    return Effect.gen(function* () {
      const root = yield* checkedRepository();

      yield* commitChange(root, {
        '.changeset/wide-elks.md': "---\n'@acme/widgets': patch\n'@acme/gadgets': patch\n---\n\nBoth.\n",
      });

      const exit = yield* checkIn(root);
      const message = messageOf(exit);

      assert.include(message, 'The changeset `wide-elks` names packages of two Projects, `gadgets` (`@acme/gadgets`) and `widgets` (`@acme/widgets`)');
    });
  });

  it.effect("fails Changesets' own pre mode, naming the `prerelease` field to start the train with instead", () => {
    return Effect.gen(function* () {
      const root = yield* checkedRepository();

      yield* commitChange(root, {
        '.changeset/pre.json': {
          changesets: [],
          initialVersions: {
            '@acme/widgets': '1.0.0',
          },
          mode: 'pre',
          tag: 'beta',
        },
      });

      const exit = yield* checkIn(root);
      const message = messageOf(exit);

      assert.include(message, "`.changeset/pre.json` puts the whole repository in Changesets' pre mode (tag `beta`)");
      assert.include(message, "`prerelease: 'beta'`");
    });
  });

  it.effect('fails two Projects of one name and a workspace in two Projects, naming them', () => {
    return Effect.gen(function* () {
      const root = yield* checkedRepository({}, WIDGETS_PROJECT, {
        ...GADGETS_PROJECT,
        name: 'widgets',
        targets: [
          {
            kind: 'npm',
            workspace: '@acme/widgets',
          },
        ],
      });

      yield* commitChange(root, {});

      const exit = yield* checkIn(root);
      const message = messageOf(exit);

      assert.include(message, 'Two Projects are named `widgets`, in packages/gadgets/release.config.ts and packages/widgets/release.config.ts');
      assert.include(message, 'The workspace `@acme/widgets` is a target of two Projects');
    });
  });

  it.effect('fails a dependent bump across Projects, naming the Project and the package', () => {
    return Effect.gen(function* () {
      const root = yield* checkedRepository();

      yield* commitChange(root, {
        '.changeset/brave-cats.md': "---\n'@acme/widgets': major\n---\n\nWidgets break.\n",
        '.changeset/calm-dogs.md': patchChangeset('@acme/gadgets'),
      });

      const exit = yield* checkIn(root);
      const message = messageOf(exit);

      assert.include(message, 'Versioning `widgets` bumps `@acme/gadgets`, a dependent of its packages that the Project `gadgets` ships');
    });
  });

  it.effect('passes a repository without a release configuration, whatever its changesets name', () => {
    return Effect.gen(function* () {
      const root = yield* committedRepository({
        '.changeset/brave-cats.md': patchChangeset('@acme/widgets'),
        'package.json': {
          name: '@acme/widgets',
          version: '1.0.0',
        },
      });

      yield* commitChange(root, {
        'index.ts': 'export const widget = 2;\n',
      });

      const exit = yield* checkIn(root);

      assert.deepStrictEqual(
        exit,
        Exit.succeed({
          projects: 0,
          targets: 0,
        }),
      );
    });
  });

  it.effect('fails a base the checkout has no history of, saying to fetch it', () => {
    return Effect.gen(function* () {
      const root = yield* checkedRepository();

      const exit = yield* checkIn(root, 'origin/missing');
      const message = messageOf(exit);

      assert.include(message, 'release-kit cannot tell what changed since `origin/missing`');
      assert.include(message, 'fetch-depth: 0');
    });
  });
});
