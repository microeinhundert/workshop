import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { git } from '@microeinhundert/git/testing';
import { type FileTree, fixtureRepository, writeFiles } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path, Runtime } from 'effect';

import { checkDocs } from '#src/features/public-surface/lib/docs-check.ts';

/**
 * A module of the public surface, with a text that tells one version of it from another.
 */
const surface = (text: string) => {
  return `// @public-surface: read by the docs.\n\nexport const TEXT = '${text}';\n`;
};

/**
 * Two projects with a docs site, `widgets` and `gears`, and one without, `tools`:
 * each has a module of its public surface, and `widgets` one that is not part of it.
 */
const FILES: FileTree = {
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
const changedRepository = Effect.fnUntraced(function* (changes: FileTree) {
  const root = yield* fixtureRepository({
    files: FILES,
    git: 'commit',
  });

  yield* writeFiles(root, changes);

  return root;
});

/**
 * What the check answers a repository whose docs are behind, since its first commit.
 */
const refusalOf = (root: string) => {
  return Effect.flip(checkDocs(root, 'main'));
};

// A live clock, since the deadline of a bounded process only a real clock fires.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('Docs check', (it) => {
  it.effect('refuses a changed module of the public surface whose project has the docs it had, naming both', () => {
    return Effect.gen(function* () {
      const root = yield* changedRepository({
        'projects/widgets/packages/widgets/src/app/added.ts': surface('new'),
        'projects/widgets/packages/widgets/src/app/widgets.ts': surface('changed'),
      });

      const refusal = yield* refusalOf(root);

      assert.strictEqual(refusal._tag, 'DocsBehind');
      assert.strictEqual(Runtime.getErrorExitCode(refusal), 1);
      assert.strictEqual(
        refusal.message,
        unindent`
          widgets's public surface changed, but projects/widgets/apps/docs/content/docs did not: update the pages there that cover it in the same change, or say in the hand-off why no doc changes. Changed:
          projects/widgets/packages/widgets/src/app/added.ts
          projects/widgets/packages/widgets/src/app/widgets.ts
        `,
      );
    });
  });

  it.effect('counts what was committed since the base as it counts what is not committed', () => {
    return Effect.gen(function* () {
      const root = yield* fixtureRepository({
        files: FILES,
        git: 'commit',
      });

      yield* git(root, ['switch', '--quiet', '--create', 'topic']);

      yield* writeFiles(root, {
        'projects/gears/packages/gears/src/app/gears.ts': surface('changed'),
      });

      yield* git(root, ['commit', '--quiet', '--all', '--message', 'Change the gears']);

      const refusal = yield* refusalOf(root);

      assert.include(refusal.message, 'projects/gears/packages/gears/src/app/gears.ts');
    });
  });

  it.effect('compares with where the branch left its base, not with what the base gained since', () => {
    return Effect.gen(function* () {
      const root = yield* fixtureRepository({
        files: FILES,
        git: 'commit',
      });

      yield* git(root, ['switch', '--quiet', '--create', 'topic']);
      yield* git(root, ['switch', '--quiet', 'main']);

      yield* writeFiles(root, {
        'projects/gears/packages/gears/src/app/gears.ts': surface('changed on main'),
        'projects/widgets/apps/docs/content/docs/index.mdx': '# Widgets, changed on main\n',
      });

      yield* git(root, ['commit', '--quiet', '--all', '--message', 'Move main on']);
      yield* git(root, ['switch', '--quiet', 'topic']);

      yield* writeFiles(root, {
        'projects/widgets/packages/widgets/src/app/widgets.ts': surface('changed'),
      });

      const refusal = yield* refusalOf(root);

      assert.include(refusal.message, 'projects/widgets/packages/widgets/src/app/widgets.ts');
      assert.notInclude(refusal.message, 'gears');
    });
  });

  it.effect('takes the docs of one project for no other', () => {
    return Effect.gen(function* () {
      const root = yield* changedRepository({
        'projects/gears/apps/docs/content/docs/index.mdx': '# Gears, changed\n',
        'projects/gears/packages/gears/src/app/gears.ts': surface('changed'),
        'projects/widgets/packages/widgets/src/app/widgets.ts': surface('changed'),
      });

      const refusal = yield* refusalOf(root);

      assert.include(refusal.message, 'projects/widgets/packages/widgets/src/app/widgets.ts');
      assert.notInclude(refusal.message, 'gears');
    });
  });

  it.effect('names every project whose docs are behind', () => {
    return Effect.gen(function* () {
      const root = yield* changedRepository({
        'projects/gears/packages/gears/src/app/gears.ts': surface('changed'),
        'projects/widgets/packages/widgets/src/app/widgets.ts': surface('changed'),
      });

      const refusal = yield* refusalOf(root);

      assert.include(refusal.message, "gears's public surface changed");
      assert.include(refusal.message, "widgets's public surface changed");
    });
  });

  it.effect('refuses where only a page git ignores was written, such as one of the generated reference', () => {
    return Effect.gen(function* () {
      const root = yield* changedRepository({
        'projects/widgets/apps/docs/content/docs/reference/cli.mdx': '# Command line\n',
        'projects/widgets/packages/widgets/src/app/widgets.ts': surface('changed'),
      });

      const refusal = yield* refusalOf(root);

      assert.strictEqual(refusal._tag, 'DocsBehind');
    });
  });

  it.effect.each([
    {
      changes: {
        'projects/widgets/apps/docs/content/docs/index.mdx': '# Widgets, changed\n',
        'projects/widgets/packages/widgets/src/app/widgets.ts': surface('changed'),
      },
      name: 'a page that changed with the surface',
    },
    {
      changes: {
        'projects/widgets/apps/docs/content/docs/more.mdx': '# More\n',
        'projects/widgets/packages/widgets/src/app/widgets.ts': surface('changed'),
      },
      name: 'a page that is new with the change',
    },
    {
      changes: {
        'projects/widgets/packages/widgets/src/shared/lib/inner.ts': 'export const INNER = 2;\n',
      },
      name: 'a changed module outside the public surface',
    },
    {
      changes: {
        'projects/widgets/packages/widgets/tests/app/widgets.test.ts': surface('a fixture'),
      },
      name: 'a file outside the sources that carries the marker',
    },
    {
      changes: {
        'projects/tools/packages/tools/src/app/tools.ts': surface('changed'),
      },
      name: 'a project without a docs site',
    },
    {
      changes: {},
      name: 'no change at all',
    },
  ])('passes $name', ({ changes }) => {
    return Effect.gen(function* () {
      const root = yield* changedRepository(changes);

      yield* checkDocs(root, 'main');
    });
  });

  it.effect('passes a deleted module, which is no part of the public surface any more', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* changedRepository({});

      yield* fileSystem.remove(path.join(root, 'projects/widgets/packages/widgets/src/app/widgets.ts'));

      yield* checkDocs(root, 'main');
    });
  });

  it.effect('fails otherwise than with a refusal for a base git does not know', () => {
    return Effect.gen(function* () {
      const root = yield* changedRepository({});

      const failure = yield* Effect.flip(checkDocs(root, 'missing'));

      assert.strictEqual(failure._tag, 'GitFailed');
    });
  });

  it.effect('fails otherwise than with a refusal for a base the branch shares no commit with', () => {
    return Effect.gen(function* () {
      const root = yield* changedRepository({});

      yield* git(root, ['switch', '--quiet', '--orphan', 'unrelated']);
      yield* git(root, ['commit', '--quiet', '--allow-empty', '--message', 'Start over']);

      const failure = yield* Effect.flip(checkDocs(root, 'main'));

      assert.strictEqual(failure._tag, 'NoCommonCommit');
    });
  });
});
