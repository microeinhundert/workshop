import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { git } from '@microeinhundert/git/testing';
import { writeFiles } from '@microeinhundert/test-kit';
import { Effect, Path } from 'effect';

import { FileToolRefused } from '#src/features/claude/model/file-tool-failures.ts';
import { callTool, makeFolders } from '#tests/helpers/file-tool-calls.ts';

/**
 * Makes the checkout a Git repository that ignores the given file, which it holds.
 */
const ignoredFile = Effect.fnUntraced(function* (checkout: string, name: string) {
  yield* git(checkout, ['init', '--quiet']);

  yield* writeFiles(checkout, {
    '.gitignore': `${name}\n`,
    [name]: 'ANTHROPIC_API_KEY=sk-ant-secret\n',
  });
});

/**
 * Makes the checkout a Git repository whose index Git cannot read.
 */
const corruptIndex = Effect.fnUntraced(function* (checkout: string) {
  yield* git(checkout, ['init', '--quiet']);

  yield* writeFiles(checkout, {
    '.git/index': 'no index\n',
  });
});

/**
 * Gives the checkout the `.git` file of a worktree whose repository is gone.
 */
const danglingGitFile = Effect.fnUntraced(function* (checkout: string) {
  yield* writeFiles(checkout, {
    '.git': 'gitdir: missing\n',
  });
});

/**
 * Makes the checkout a Git repository whose `HEAD` Git cannot read, which Git then takes for no repository.
 */
const corruptHead = Effect.fnUntraced(function* (checkout: string) {
  yield* git(checkout, ['init', '--quiet']);

  yield* writeFiles(checkout, {
    '.git/HEAD': 'no head\n',
  });
});

/**
 * Makes the checkout a Git repository that ignores `.env` by its `.gitignore`, and whose `HEAD` Git cannot read.
 */
const excludedByIgnoreFile = Effect.fnUntraced(function* (checkout: string) {
  yield* ignoredFile(checkout, '.env');

  yield* writeFiles(checkout, {
    '.git/HEAD': 'no head\n',
  });
});

/**
 * Makes the checkout a Git repository that ignores `.env` by its own `info/exclude`, and whose `HEAD` Git cannot read.
 */
const excludedByInfo = Effect.fnUntraced(function* (checkout: string) {
  yield* git(checkout, ['init', '--quiet']);

  yield* writeFiles(checkout, {
    '.env': 'ANTHROPIC_API_KEY=sk-ant-secret\n',
    '.git/HEAD': 'no head\n',
    '.git/info/exclude': '.env\n',
  });
});

/**
 * Makes the checkout a Git repository that ignores `.env` by an excludes file of its own configuration, and whose
 * `HEAD` Git cannot read.
 */
const excludedByConfiguredFile = Effect.fnUntraced(function* (checkout: string) {
  yield* git(checkout, ['init', '--quiet']);
  yield* git(checkout, ['config', 'core.excludesFile', '.git/excluded']);

  yield* writeFiles(checkout, {
    '.env': 'ANTHROPIC_API_KEY=sk-ant-secret\n',
    '.git/excluded': '.env\n',
    '.git/HEAD': 'no head\n',
  });
});

layer(NodeServices.layer)('File tools and what Git ignores', (it) => {
  it.effect('refuses to read a file of the checkout that Git ignores', () => {
    return Effect.gen(function* () {
      const folders = yield* makeFolders();
      yield* ignoredFile(folders.checkout, '.env');

      const read = yield* callTool(folders, 'read_file', {
        path: '.env',
      });

      deepStrictEqual(
        read.result,
        FileToolRefused.make({
          message: '.env is ignored by Git, like local secrets and build output; read the files Git tracks.',
        }),
      );
    });
  });

  it.effect('reads a file of a checkout that is no Git repository', () => {
    return Effect.gen(function* () {
      const folders = yield* makeFolders();

      const read = yield* callTool(folders, 'read_file', {
        path: 'site/src/library.tsx',
      });

      assert.isFalse(read.isFailure);
    });
  });

  it.effect.each([
    {
      breakGit: corruptHead,
      broken: 'its `HEAD` cannot be read',
    },
    {
      breakGit: corruptIndex,
      broken: 'its index cannot be read',
    },
    {
      breakGit: danglingGitFile,
      broken: 'its `.git` file points nowhere',
    },
  ])('refuses to read a file of a checkout where Git cannot say whether it is ignored, since $broken', ({ breakGit }) => {
    return Effect.gen(function* () {
      const folders = yield* makeFolders();
      yield* breakGit(folders.checkout);

      const read = yield* callTool(folders, 'read_file', {
        path: 'site/src/library.tsx',
      });

      assert.isTrue(read.isFailure);
      deepStrictEqual(
        read.result,
        FileToolRefused.make({
          message: 'Git could not say whether site/src/library.tsx is ignored, so it is not read: an ignored file may hold local secrets.',
        }),
      );
    });
  });

  it.effect('refuses to read the root of a repository as the folder it is', () => {
    return Effect.gen(function* () {
      const folders = yield* makeFolders();
      yield* git(folders.checkout, ['init', '--quiet']);

      const read = yield* callTool(folders, 'read_file', {
        path: '.',
      });

      deepStrictEqual(
        read.result,
        FileToolRefused.make({
          message: '. is a folder or larger than 256 KiB; list or search it instead.',
        }),
      );
    });
  });

  it.effect('refuses to read a file that a repository inside a checkout of none ignores', () => {
    return Effect.gen(function* () {
      const folders = yield* makeFolders();
      const path = yield* Path.Path;
      const clone = path.join(folders.checkout, 'clone');

      yield* writeFiles(clone, {
        'README.md': '# Clone\n',
      });

      yield* ignoredFile(clone, '.env');

      const read = yield* callTool(folders, 'read_file', {
        path: 'clone/.env',
      });

      deepStrictEqual(
        read.result,
        FileToolRefused.make({
          message: 'Git could not say whether clone/.env is ignored, so it is not read: an ignored file may hold local secrets.',
        }),
      );
    });
  });

  it.effect.each([
    {
      excluded: excludedByIgnoreFile,
      excludedBy: 'its `.gitignore`',
    },
    {
      excluded: excludedByInfo,
      excludedBy: '`.git/info/exclude`',
    },
    {
      excluded: excludedByConfiguredFile,
      excludedBy: 'its `core.excludesFile`',
    },
  ])('refuses to search a repository Git cannot read, whose secret only $excludedBy ignores', ({ excluded }) => {
    return Effect.gen(function* () {
      const folders = yield* makeFolders();
      yield* excluded(folders.checkout);

      const found = yield* callTool(folders, 'search_files', {
        path: '.',
        pattern: 'ANTHROPIC_API_KEY',
      });

      deepStrictEqual(
        found.result,
        FileToolRefused.make({
          message: 'Git could not say what it ignores in ., so it is not searched: a search could print ignored files.',
        }),
      );
    });
  });

  it.effect('searches a repository without the files it ignores', () => {
    return Effect.gen(function* () {
      const folders = yield* makeFolders();
      yield* ignoredFile(folders.checkout, '.env');

      const found = yield* callTool(folders, 'search_files', {
        path: '.',
        pattern: 'library starts|ANTHROPIC_API_KEY',
      });

      assert.strictEqual(found.result, 'site/src/library.tsx:1:export const title = "Your library starts here.";');
    });
  });

  it.effect.each([
    {
      searched: 'site',
    },
    {
      searched: 'site/src/library.tsx',
    },
  ])('searches $searched of a checkout that is no Git repository', ({ searched }) => {
    return Effect.gen(function* () {
      const folders = yield* makeFolders();

      const found = yield* callTool(folders, 'search_files', {
        path: searched,
        pattern: 'library starts',
      });

      assert.strictEqual(found.result, 'site/src/library.tsx:1:export const title = "Your library starts here.";');
    });
  });
});
