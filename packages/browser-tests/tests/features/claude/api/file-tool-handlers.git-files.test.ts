import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { git } from '@microeinhundert/git/testing';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path } from 'effect';

import { FileToolRefused } from '#src/features/claude/model/file-tool-failures.ts';
import { FileContentSchema } from '#src/features/claude/model/file-tools.ts';
import { callTool, makeFolders } from '#tests/helpers/file-tool-calls.ts';

/**
 * A credential as `actions/checkout` keeps one in a checkout's configuration.
 */
const CREDENTIAL = 'AUTHORIZATION: basic c2VjcmV0';

/**
 * What a tool answers for a path among Git's own files.
 */
const gitFileRefusal = (requested: string) => {
  return FileToolRefused.make({
    message: `${requested} is one of Git's own files (\`.git\`), which are not read, since they can hold credentials.`,
  });
};

/**
 * Makes a folder a repository whose configuration holds a credential.
 */
const repositoryWithCredential = Effect.fnUntraced(function* (folder: string) {
  yield* writeFiles(folder, {
    'README.md': '# Widgets\n',
  });

  yield* git(folder, ['init', '--quiet']);
  yield* git(folder, ['config', 'http.extraheader', CREDENTIAL]);
});

/**
 * The folders of a task whose checkout is a repository with a credential, holding a nested repository with one.
 */
const makeRepositories = Effect.fnUntraced(function* () {
  const path = yield* Path.Path;
  const folders = yield* makeFolders();

  yield* repositoryWithCredential(folders.checkout);
  yield* repositoryWithCredential(path.join(folders.checkout, 'clone'));

  return folders;
});

layer(NodeServices.layer)('File tools and the files of Git', (it) => {
  it.effect.each([
    {
      requested: '.git/config',
    },
    {
      requested: 'clone/.git/config',
    },
  ])('refuses to read $requested, which can hold a credential', ({ requested }) => {
    return Effect.gen(function* () {
      const folders = yield* makeRepositories();

      const read = yield* callTool(folders, 'read_file', {
        path: requested,
      });

      deepStrictEqual(read.result, gitFileRefusal(requested));
    });
  });

  it.effect('refuses to read the `.git` file of a submodule', () => {
    return Effect.gen(function* () {
      const folders = yield* makeFolders();
      const library = yield* temporaryDirectory();

      yield* repositoryWithCredential(library);
      yield* git(library, ['add', '--all']);
      yield* git(library, ['commit', '--quiet', '--message', 'Add the readme']);
      yield* git(folders.checkout, ['init', '--quiet']);
      yield* git(folders.checkout, ['-c', 'protocol.file.allow=always', 'submodule', '--quiet', 'add', library, 'vendor']);

      const read = yield* callTool(folders, 'read_file', {
        path: 'vendor/.git',
      });

      deepStrictEqual(read.result, gitFileRefusal('vendor/.git'));
    });
  });

  it.effect('refuses to read a link that leads into `.git`', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folders = yield* makeRepositories();

      yield* fileSystem.symlink('.git/config', path.join(folders.checkout, 'settings'));

      const read = yield* callTool(folders, 'read_file', {
        path: 'settings',
      });

      deepStrictEqual(read.result, gitFileRefusal('settings'));
    });
  });

  it.effect('refuses to read `.git` spelled in capitals, which names it where letter case does not count', () => {
    return Effect.gen(function* () {
      const folders = yield* makeFolders();

      // A folder of this spelling, so the file is there also where the file system takes letter case apart.
      yield* writeFiles(folders.checkout, {
        '.GIT/config': CREDENTIAL,
      });

      const read = yield* callTool(folders, 'read_file', {
        path: '.GIT/config',
      });

      deepStrictEqual(read.result, gitFileRefusal('.GIT/config'));
    });
  });

  it.effect.each([
    {
      requested: '.git',
    },
    {
      requested: 'clone/.git',
    },
  ])('refuses to list $requested', ({ requested }) => {
    return Effect.gen(function* () {
      const folders = yield* makeRepositories();

      const listed = yield* callTool(folders, 'list_files', {
        path: requested,
      });

      deepStrictEqual(listed.result, gitFileRefusal(requested));
    });
  });

  it.effect('lists `.git` by its name among the entries of its folder, like any entry', () => {
    return Effect.gen(function* () {
      const folders = yield* makeRepositories();

      const listed = yield* callTool(folders, 'list_files', {
        path: 'clone',
      });

      assert.deepStrictEqual(listed.result, ['.git/', 'README.md']);
    });
  });

  it.effect.each([
    {
      searched: '.',
    },
    {
      searched: '.git',
    },
    {
      searched: '.git/config',
    },
  ])('finds nothing that stands only in `.git`, searching $searched', ({ searched }) => {
    return Effect.gen(function* () {
      const folders = yield* makeRepositories();

      const found = yield* callTool(folders, 'search_files', {
        path: searched,
        pattern: 'AUTHORIZATION',
      });

      assert.strictEqual(found.result, 'No matches.');
    });
  });

  it.effect('reads a `.git` folder of the scratch folder, which is no part of the checkout', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const folders = yield* makeFolders();

      yield* writeFiles(folders.scratch, {
        '.git/notes': 'Seen on the start page.\n',
      });

      const read = yield* callTool(folders, 'read_file', {
        path: path.join(folders.scratch, '.git', 'notes'),
      });

      deepStrictEqual(
        read.result,
        FileContentSchema.cases.Text.make({
          text: 'Seen on the start page.\n',
        }),
      );
    });
  });
});
