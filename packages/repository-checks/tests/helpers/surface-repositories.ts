import { NodeServices } from '@effect/platform-node';
import { type FileTree, fixtureRepository, writeFiles } from '@microeinhundert/test-kit';
import { ConfigProvider, Effect, Layer } from 'effect';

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
