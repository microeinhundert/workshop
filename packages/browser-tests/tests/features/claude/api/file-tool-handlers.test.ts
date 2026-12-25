import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Array, Effect, FileSystem, Path } from 'effect';

import { FileToolRefused } from '#src/features/claude/model/file-tool-failures.ts';
import { FileContentSchema } from '#src/features/claude/model/file-tools.ts';
import { callTool, makeFolders } from '#tests/helpers/file-tool-calls.ts';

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
