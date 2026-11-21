import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Path, type Schema, Stream } from 'effect';
import { ChildProcess } from 'effect/process';

import { fileToolHandlers } from '#src/claude/file-tool-handlers.ts';
import { FileContentSchema, FileToolRefused, FileTools } from '#src/claude/file-tools.ts';
import { requireSuccess, runTool, TOOL_SHUTDOWN_GRACE } from '#src/tools/tool-run.ts';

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
  const checkout = yield* fileSystem.makeTempDirectoryScoped();
  const scratch = yield* fileSystem.makeTempDirectoryScoped();

  yield* fileSystem.makeDirectory(path.join(checkout, 'site/src'), {
    recursive: true,
  });
  yield* fileSystem.writeFileString(path.join(checkout, 'site/src/gallery.tsx'), 'export const title = "Your collection starts here.";\n');
  yield* fileSystem.writeFile(path.join(scratch, 'failure.png'), PNG_SIGNATURE);
  yield* fileSystem.writeFileString(path.join(scratch, 'pull-request.md'), '# Show the gallery\n');

  return {
    checkout,
    scratch,
  };
});

/**
 * Makes the checkout a Git repository that ignores the given file, which it holds.
 */
const ignoredFile = Effect.fnUntraced(function* (checkout: string, name: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* Effect.flatMap(
    runTool(
      'git init',
      ChildProcess.make('git', ['init', '--quiet'], {
        cwd: checkout,
        forceKillAfter: TOOL_SHUTDOWN_GRACE,
      }),
    ),
    requireSuccess,
  );
  yield* fileSystem.writeFileString(path.join(checkout, '.gitignore'), `${name}\n`);
  yield* fileSystem.writeFileString(path.join(checkout, name), 'ANTHROPIC_API_KEY=sk-ant-secret\n');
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
        path: 'site/src/gallery.tsx',
      });

      assert.deepStrictEqual(
        read.result,
        FileContentSchema.cases.Text.make({
          text: 'export const title = "Your collection starts here.";\n',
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
      assert.deepStrictEqual(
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

      assert.deepStrictEqual(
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

      assert.deepStrictEqual(
        read.result,
        FileToolRefused.make({
          message: '.env is ignored by Git, like local secrets and build output; read the files Git tracks.',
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

  it.effect('finds the lines that match a pattern, each naming its file relative to the checkout', () => {
    return Effect.gen(function* () {
      const folders = yield* makeFolders();

      const found = yield* callTool(folders, 'search_files', {
        path: 'site',
        pattern: 'collection starts',
      });

      assert.strictEqual(found.result, 'site/src/gallery.tsx:1:export const title = "Your collection starts here.";');
    });
  });

  it.effect('names a match of the scratch folder by its absolute path', () => {
    return Effect.gen(function* () {
      const folders = yield* makeFolders();
      const path = yield* Path.Path;

      const found = yield* callTool(folders, 'search_files', {
        path: folders.scratch,
        pattern: 'gallery',
      });

      assert.strictEqual(found.result, `${path.join(folders.scratch, 'pull-request.md')}:1:# Show the gallery`);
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
