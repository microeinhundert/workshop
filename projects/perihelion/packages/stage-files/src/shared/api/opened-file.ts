import { absentWhenMissing } from '@microeinhundert/effect-kit';
import { ByteSize, Effect, Equal, FileSystem, Number, Option, PlatformError, Stream, Struct, Tuple } from 'effect';

import type { ServedFile } from '#src/shared/model/served-file.ts';

/**
 * How many bytes are read from the disk at once.
 */
const PIECE = 65_536;

/**
 * A file that is open, so that what is sent is the content that was looked at, whatever takes its place by
 * then. Its bytes end in a failure where it is written meanwhile, before the last of them is given.
 */
export interface OpenedFile extends ServedFile {
  readonly info: FileSystem.File.Info;
}

/**
 * The failure of a file that was written since it was opened: what was read of it may
 * be of two contents, so who asked for it has to learn that it did not get it whole.
 */
const writtenMeanwhile = (path: string) => {
  return PlatformError.systemError({
    _tag: 'UnexpectedEof',
    description: 'the file changed while it was read',
    method: 'readAlloc',
    module: 'FileSystem',
    pathOrDescriptor: path,
  });
};

/**
 * What changes with the content of a file that stays the same file.
 */
const contentPrint = Struct.pick<FileSystem.File.Info, readonly ['mtime', 'size']>(['mtime', 'size']);

/**
 * Fails where an open file was written since it was opened.
 */
const requireUnwritten = (path: string, file: FileSystem.File, info: FileSystem.File.Info) => {
  return file.stat.pipe(
    Effect.filterOrFail(
      (now) => {
        return Equal.equals(contentPrint(now), contentPrint(info));
      },
      () => {
        return writtenMeanwhile(path);
      },
    ),
  );
};

/**
 * The bytes of an open file, read a piece at a time as they are asked for.
 */
const bytesOf = (path: string, file: FileSystem.File, info: FileSystem.File.Info) => {
  const size = ByteSize.toNumberUnsafe(info.size);

  return Stream.paginate(
    0,
    Effect.fnUntraced(function* (position) {
      if (position >= size) {
        return Tuple.make([], Option.none<number>());
      }

      const read = yield* file.readAlloc(Number.min(PIECE, size - position), {
        position: BigInt(position),
      });

      const piece = yield* Effect.fromOption(read, () => {
        return writtenMeanwhile(path);
      });

      const next = position + piece.length;

      // Before the last piece is given: with it whoever asked has all that was announced, and takes it for whole.
      if (next >= size) {
        yield* requireUnwritten(path, file, info);
      }

      return Tuple.make([piece], Option.some(next));
    }),
  );
};

/**
 * Opens a file for the scope, none where there is none. A path that ends in a symbolic
 * link leads to no file here, and neither does one to what never ends, such as a pipe.
 * The folders on the way to it may be links: who names the path looks at those.
 */
export const openFile = Effect.fn('openFile')(
  function* (path: string) {
    const fileSystem = yield* FileSystem.FileSystem;
    const { type } = yield* fileSystem.lstat(path);

    if (type !== 'File') {
      return Option.none<OpenedFile>();
    }

    // Not through a link either that took the file's place since the look at it.
    const file = yield* fileSystem.open(path, {
      noFollow: true,
    });

    const info = yield* file.stat;

    return Option.some<OpenedFile>({
      bytes: bytesOf(path, file, info),
      info,
      size: ByteSize.toNumberUnsafe(info.size),
    });
  },
  absentWhenMissing,
  Effect.map(Option.flatten),
);
