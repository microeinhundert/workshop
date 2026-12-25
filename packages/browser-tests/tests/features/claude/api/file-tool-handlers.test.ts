import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { git } from '@microeinhundert/git/testing';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Path, type Schema, Stream } from 'effect';

import { fileToolHandlers } from '#src/features/claude/api/file-tool-handlers.ts';
import { FileToolRefused } from '#src/features/claude/model/file-tool-failures.ts';
import { FileContentSchema, FileTools } from '#src/features/claude/model/file-tools.ts';

/**
 * The first bytes of every PNG file.
 */
const PNG_SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/**
 * A checkout with a page component and a screenshot, and an empty scratch folder next to it.
 */
const makeFolders = Effect.fnUntraced(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const checkout = yield* temporaryDirectory({
    'site/src/library.tsx': 'export const title = "Your library starts here.";\n',
  });

  const scratch = yield* temporaryDirectory({
    'pull-request.md': '# Show the library\n',
  });

  yield* fileSystem.writeFile(path.join(scratch, 'failure.png'), PNG_SIGNATURE);

  return {
    checkout,
    scratch,
  };
});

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
 * Calls one file tool as Claude would, with the handlers of a task over the given folders, and returns its result.
 */
const callTool = Effect.fnUntraced(function* (
  folders: {
    readonly checkout: string;
    readonly scratch: string;
  },
  name: keyof typeof FileTools.tools,
  params: Schema.Json,
) {
  const handlers = yield* fileToolHandlers(folders);
  const toolkit = yield* Effect.provide(FileTools, handlers);
  const results = yield* Effect.flatMap(toolkit.handle(name, params), Stream.runCollect);

  return yield* Effect.fromOption(Array.last(results));
});

layer(NodeServices.layer)('File tools', (it) => {
  it.effect('reads a text file of the checkout by its path relative to the checkout', () => {
    return Effect.gen(function* () {
      const folders = yield* makeFolders();

      const read = yield* callTool(folders, 'read_file', {
        path: 'site/src/library.tsx',
      });

      assert.deepStrictEqual(
        read.result,
        FileContentSchema.cases.Text.make({
          text: 'export const title = "Your library starts here.";\n',
        }),
      );
    });
  });

  it.effect('shows a PNG file to Claude as an image', () => {
    return Effect.gen(function* () {
      const folders = yield* makeFolders();
      const path = yield* Path.Path;

      const read = yield* callTool(folders, 'read_file', {
        path: path.join(folders.scratch, 'failure.png'),
      });

      assert.deepStrictEqual(
        Array.map(read.modelOutput ?? [], (part) => {
          return part.type;
        }),
        ['file'],
      );
    });
  });

  it.effect('refuses to read a file outside the checkout and the scratch folder', () => {
    return Effect.gen(function* () {
      const folders = yield* makeFolders();

      const read = yield* callTool(folders, 'read_file', {
        path: '/etc/hosts',
      });

      assert.isTrue(read.isFailure);
      deepStrictEqual(
        read.result,
        FileToolRefused.make({
          message: '/etc/hosts lies outside the checkout and the scratch folder.',
        }),
      );
    });
  });

  it.effect('refuses to read a file of the checkout that links to a file outside it', () => {
    return Effect.gen(function* () {
      const folders = yield* makeFolders();
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      yield* fileSystem.symlink('/etc/hosts', path.join(folders.checkout, 'hosts'));

      const read = yield* callTool(folders, 'read_file', {
        path: 'hosts',
      });

      deepStrictEqual(
        read.result,
        FileToolRefused.make({
          message: 'hosts lies outside the checkout and the scratch folder.',
        }),
      );
    });
  });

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

  it.effect('lists a folder sorted, marking folders with a trailing slash', () => {
    return Effect.gen(function* () {
      const folders = yield* makeFolders();

      const listed = yield* callTool(folders, 'list_files', {
        path: 'site',
      });

      assert.deepStrictEqual(listed.result, ['src/']);
    });
  });

  it.effect('lists a symbolic link by its bare name, also one that names nothing', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folders = yield* makeFolders();
      const path = yield* Path.Path;

      yield* fileSystem.symlink(path.join(folders.scratch, 'missing.md'), path.join(folders.scratch, 'dangling.md'));

      const listed = yield* callTool(folders, 'list_files', {
        path: folders.scratch,
      });

      assert.include(listed.result, 'dangling.md');
    });
  });

  it.effect('finds the lines that match a pattern, each naming its file relative to the checkout', () => {
    return Effect.gen(function* () {
      const folders = yield* makeFolders();

      const found = yield* callTool(folders, 'search_files', {
        path: 'site',
        pattern: 'library starts',
      });

      assert.strictEqual(found.result, 'site/src/library.tsx:1:export const title = "Your library starts here.";');
    });
  });

  it.effect('names a match of the scratch folder by its absolute path', () => {
    return Effect.gen(function* () {
      const folders = yield* makeFolders();
      const path = yield* Path.Path;

      const found = yield* callTool(folders, 'search_files', {
        path: folders.scratch,
        pattern: 'Show the',
      });

      assert.strictEqual(found.result, `${path.join(folders.scratch, 'pull-request.md')}:1:# Show the library`);
    });
  });

  it.effect('answers a search without matches', () => {
    return Effect.gen(function* () {
      const folders = yield* makeFolders();

      const found = yield* callTool(folders, 'search_files', {
        path: '.',
        pattern: 'never written anywhere',
      });

      assert.strictEqual(found.result, 'No matches.');
    });
  });
});
