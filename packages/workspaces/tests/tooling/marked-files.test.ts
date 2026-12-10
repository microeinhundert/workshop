import { execFileSync } from 'node:child_process';

import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { type FileTree, fileTree } from '#tests/helpers/file-tree.ts';
import { markedFiles } from '#tooling/marked-files.ts';

/**
 * The files every case searches: two modules that carry the marker on a line of its own, and three that only look like
 * it (the marker quoted inside a line, a longer marker that starts with the same name, and no marker at all).
 */
const FILES: FileTree = {
  'docs/guide.md': '// @node-only: a guide outside src/ that carries the marker.\n',
  'src/longer.ts': '// @node-only-ish: another marker, which starts with the same name.\nexport {};\n',
  'src/marked.ts': '// @node-only: runs a child process.\nexport {};\n',
  'src/nested/bare.ts': 'export {};\n// @node-only\n',
  'src/plain.ts': 'export {};\n',
  'src/quoted.ts': "export const MARKER = '// @node-only';\n",
};

/**
 * Runs git in a fixture folder, as a person at a shell would.
 */
const git = (folder: string, args: readonly string[]) => {
  return Effect.sync(() => {
    return execFileSync('git', args, {
      cwd: folder,
      encoding: 'utf8',
    });
  });
};

/**
 * A fixture repository holding the given files, all of them tracked.
 */
const repository = Effect.fnUntraced(function* (files: FileTree) {
  const root = yield* fileTree(files);

  yield* git(root, ['init', '--quiet']);
  yield* git(root, ['add', '--all']);

  return root;
});

layer(NodeServices.layer)('markedFiles', (it) => {
  it.effect('finds the files with a line that starts with the marker, by their path from the folder, in alphabetical order', () => {
    return Effect.gen(function* () {
      const root = yield* repository(FILES);

      const found = markedFiles({
        folder: root,
        marker: 'node-only',
      });

      assert.deepStrictEqual(found, ['docs/guide.md', 'src/marked.ts', 'src/nested/bare.ts']);
    });
  });

  it.effect('searches only below the pathspecs it is given', () => {
    return Effect.gen(function* () {
      const root = yield* repository(FILES);

      const found = markedFiles({
        folder: root,
        marker: 'node-only',
        pathspecs: ['src'],
      });

      assert.deepStrictEqual(found, ['src/marked.ts', 'src/nested/bare.ts']);
    });
  });

  it.effect('finds a new file git does not track yet, and none that git ignores', () => {
    return Effect.gen(function* () {
      const root = yield* repository({
        '.gitignore': 'dist/\n',
        'src/marked.ts': '// @node-only: tracked.\n',
      });

      const extra = yield* Effect.sync(() => {
        execFileSync('mkdir', ['-p', 'dist', 'src/new'], {
          cwd: root,
        });
        execFileSync('cp', ['src/marked.ts', 'dist/built.ts'], {
          cwd: root,
        });
        execFileSync('cp', ['src/marked.ts', 'src/new/untracked.ts'], {
          cwd: root,
        });

        return markedFiles({
          folder: root,
          marker: 'node-only',
        });
      });

      assert.deepStrictEqual(extra, ['src/marked.ts', 'src/new/untracked.ts']);
    });
  });

  it.effect('finds no file for a marker none carries', () => {
    return Effect.gen(function* () {
      const root = yield* repository(FILES);

      const found = markedFiles({
        folder: root,
        marker: 'public-surface',
      });

      assert.deepStrictEqual(found, []);
    });
  });

  it.effect('finds no file in a folder outside a git repository, where git tracks none', () => {
    return Effect.gen(function* () {
      const root = yield* fileTree(FILES);

      const found = markedFiles({
        folder: root,
        marker: 'node-only',
      });

      assert.deepStrictEqual(found, []);
    });
  });

  it.effect('refuses a marker that is not a lower-case name, which the search would read as a pattern', () => {
    return Effect.gen(function* () {
      const root = yield* repository(FILES);

      assert.throws(() => {
        markedFiles({
          folder: root,
          marker: 'node.only',
        });
      }, /The marker `node\.only` is not a name/u);
    });
  });

  it.effect('fails naming the folder when git cannot search it', () => {
    return Effect.gen(function* () {
      const root = yield* fileTree({});

      assert.throws(() => {
        markedFiles({
          folder: `${root}/missing`,
          marker: 'node-only',
        });
      }, /could not be searched for the marker `node-only`: git did not start/u);
    });
  });
});
