import { NodeServices } from '@effect/platform-node';
import { BY_GITHUB, git } from '@microeinhundert/git/testing';
import { type FileTree, fixtureRepository, withEnvironment, writeFiles } from '@microeinhundert/test-kit';
import { ConfigProvider, Effect, Layer, Path } from 'effect';

import { checkDocs } from '#src/features/public-surface/lib/docs-check.ts';

/**
 * The services the suites of the docs check run on: the environment is
 * empty, so that no description the shell names is read.
 */
export const docsCheckServices = Layer.merge(
  NodeServices.layer,
  ConfigProvider.layer(
    ConfigProvider.fromEnv({
      env: {},
    }),
  ),
);

/**
 * A module of the public surface, with a text that tells one version of it from another.
 */
export const surface = (text: string) => {
  return `// @public-surface: read by the docs.\n\nexport const TEXT = '${text}';\n`;
};

/**
 * Two projects with a docs site, `widgets` and `gears`, and one without, `tools`:
 * each has a module of its public surface, and `widgets` one that is not part of it.
 */
export const FILES: FileTree = {
  '.gitignore': 'reference/\n',
  'projects/gears/apps/docs/content/docs/index.mdx': '# Gears\n',
  'projects/gears/packages/gears/src/app/gears.ts': surface('start'),
  'projects/tools/packages/tools/src/app/tools.ts': surface('start'),
  'projects/widgets/apps/docs/content/docs/index.mdx': '# Widgets\n',
  'projects/widgets/packages/widgets/src/app/widgets.ts': surface('start'),
  'projects/widgets/packages/widgets/src/shared/lib/inner.ts': 'export const INNER = 1;\n',
};

/**
 * A repository of these projects with one commit, on which the given files are written and not committed.
 */
export const changedRepository = Effect.fnUntraced(function* (changes: FileTree) {
  const root = yield* fixtureRepository({
    files: FILES,
    git: 'commit',
  });

  yield* writeFiles(root, changes);

  return root;
});

/**
 * Writes files and commits all that changed.
 */
export const commitChanges = Effect.fnUntraced(function* (root: string, changes: FileTree, message: string) {
  yield* writeFiles(root, changes);
  yield* git(root, ['add', '--all']);
  yield* git(root, ['commit', '--quiet', '--message', message]);
});

/**
 * Writes files and commits all that changed as GitHub commits: a suggestion
 * it applies, or a pull request it squashes, whose subject ends with its number.
 */
export const commitOnGitHub = Effect.fnUntraced(function* (root: string, changes: FileTree, message: string) {
  yield* commitChanges(root, changes, message);
  yield* git(root, ['commit', '--quiet', '--amend', '--no-edit'], BY_GITHUB);
});

/**
 * Checks a repository as CI does a pull request, whose description is the repository's `description.md`.
 */
export const checkPullRequest = Effect.fnUntraced(function* (root: string) {
  const path = yield* Path.Path;

  yield* checkDocs(root, 'main').pipe(
    withEnvironment({
      PULL_REQUEST_DESCRIPTION_FILE: path.join(root, 'description.md'),
    }),
  );
});
