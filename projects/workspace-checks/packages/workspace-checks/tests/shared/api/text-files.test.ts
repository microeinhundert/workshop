import { assert, layer } from '@effect/vitest';
import { ByteSize, Effect, FileSystem, Layer, Option, Path, pipe, PlatformError, String } from 'effect';

import { textFiles } from '#src/shared/api/text-files.ts';

/**
 * The error of a file system call on a file that is gone.
 */
const gone = (method: string) => {
  return Effect.fail(
    PlatformError.systemError({
      _tag: 'NotFound',
      method,
      module: 'FileSystem',
    }),
  );
};

/**
 * What `lstat` tells of a regular file.
 */
const REGULAR_FILE: FileSystem.File.Info = {
  atime: Option.none(),
  birthtime: Option.none(),
  blksize: Option.none(),
  blocks: Option.none(),
  dev: 0n,
  gid: Option.none(),
  ino: Option.none(),
  mode: 0o644,
  mtime: Option.none(),
  nlink: Option.none(),
  rdev: Option.none(),
  size: ByteSize.bytes(1),
  type: 'File',
  uid: Option.none(),
};

/**
 * A file system where every file is gone by the time it is read, and `gone-early.md` already when it is looked at.
 */
const VANISHING = Layer.merge(
  FileSystem.layerNoop({
    lstat: (path) => {
      if (pipe(path, String.endsWith('gone-early.md'))) {
        return gone('lstat');
      }

      return Effect.succeed(REGULAR_FILE);
    },
    readFileString: () => {
      return gone('readFileString');
    },
  }),
  Path.layer,
);

layer(VANISHING)('text files', (it) => {
  it.effect('leaves out a file removed before the checks look at it, instead of failing the run', () => {
    return Effect.gen(function* () {
      const files = yield* textFiles('/work/repository', ['gone-early.md']);

      assert.deepStrictEqual(files, []);
    });
  });

  it.effect('leaves out a file removed between looking at it and reading it, instead of failing the run', () => {
    return Effect.gen(function* () {
      const files = yield* textFiles('/work/repository', ['gone-late.md']);

      assert.deepStrictEqual(files, []);
    });
  });
});
