import { ByteSize, Effect, FileSystem, Path, Predicate, Struct } from 'effect';

import { type PackedFile, type PlainFile, type ReleaseFile, withVersion } from '#src/features/config/model/release-files.ts';
import { buildFix, foundAt, type ReadyReleaseFile, type UnreadyReleaseFile, writtenAt } from '#src/features/kinds/lib/built-file.ts';
import { packedContent, packedFile } from '#src/features/kinds/lib/packed-file.ts';
import type { BuiltContent } from '#src/features/kinds/model/built-content.ts';
import { ReleaseFileRefused } from '#src/features/kinds/model/release-file-failures.ts';

/**
 * The size GitHub takes no release file of: each must be smaller.
 */
export const RELEASE_FILE_LIMIT = ByteSize.gibibytes(2);

/**
 * Refuses a file GitHub would not take for its size.
 */
const withinLimit = Effect.fnUntraced(function* (ready: ReadyReleaseFile) {
  if (ByteSize.isGreaterThanOrEqualTo(ready.size, RELEASE_FILE_LIMIT)) {
    return yield* ReleaseFileRefused.make({
      fix: 'Attach less, or split it into several release files, then run release-kit again.',
      message: `\`${ready.name}\` is ${ByteSize.format(ready.size)} as it would be uploaded, and GitHub takes only files under ${ByteSize.format(RELEASE_FILE_LIMIT)}.`,
    });
  }

  return ready;
});

/**
 * What lies where a file should, in words.
 */
const kindWords = (type: FileSystem.File.Type) => {
  if (type !== 'Directory') {
    return 'no regular file';
  }

  return 'a folder';
};

/**
 * A file attached as it is, with its path as the configuration writes it and when it was last written.
 */
const plainFile = Effect.fnUntraced(function* ({ file, folder, name, version }: UnreadyReleaseFile<PlainFile>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const shown = withVersion(file.file, version);
  const source = path.join(folder, shown);
  const info = yield* fileSystem.stat(source).pipe(foundAt(file, source, `\`${shown}\`, which \`${name}\` is, is not there.`));

  if (info.type !== 'File') {
    return yield* ReleaseFileRefused.make({
      fix: 'Name one file, or have the folder packed: `pack` in place of `file`, under a name that ends in `.tar.gz`.',
      message: `\`${shown}\` is ${kindWords(info.type)}, and \`${name}\` attaches one file as it is.`,
    });
  }

  if (ByteSize.isZero(info.size)) {
    return yield* ReleaseFileRefused.make({
      fix: buildFix(file),
      message: `\`${shown}\`, which \`${name}\` is, is empty.`,
    });
  }

  return {
    file: source,
    name,
    shown,
    size: info.size,
    written: writtenAt(info),
  };
});

/**
 * Whether a release file is packed from files and folders, not attached as it is.
 */
export const isPacked = (file: ReleaseFile): file is PackedFile => {
  return Predicate.isNotUndefined(file.pack);
};

/**
 * A release file of the workspace in a folder at a version, to be made ready.
 */
const unreadyFile = <File extends ReleaseFile>(folder: string, file: File, version: string): UnreadyReleaseFile<File> => {
  return {
    file,
    folder,
    name: withVersion(file.name, version),
    version,
  };
};

/**
 * What a release file of the workspace in a folder is made of at a version, before it is made ready. Refused is what
 * is missing, empty or of the wrong kind, and a link that would be broken on another machine.
 */
export const builtContent = Effect.fn('builtContent')(function* (folder: string, file: ReleaseFile, version: string) {
  if (isPacked(file)) {
    return yield* packedContent(unreadyFile(folder, file, version));
  }

  const fileSystem = yield* FileSystem.FileSystem;
  const plain = yield* plainFile(unreadyFile(folder, file, version));
  // What is attached is what a link leads to, so that is what tells when it was built.
  const source = yield* fileSystem.realPath(plain.file).pipe(foundAt(file, plain.file, `\`${plain.shown}\`, which \`${plain.name}\` is, is not there.`));

  const content: BuiltContent = {
    entries: [
      {
        places: [
          {
            source,
            written: plain.written,
          },
        ],
        shown: plain.shown,
      },
    ],
    size: plain.size,
  };

  return content;
});

/**
 * Readies a release file of the workspace in a folder at a version: a `file` is taken where it lies, and `pack` is
 * packed into a temporary folder that is removed with the scope. Refused is what is missing, empty or of the wrong
 * kind, a link that would be broken on another machine, and a file of GitHub's limit or more.
 */
export const readyReleaseFile = Effect.fn('readyReleaseFile')(function* (folder: string, file: ReleaseFile, version: string) {
  if (isPacked(file)) {
    const packed = yield* packedFile(unreadyFile(folder, file, version));

    return yield* withinLimit(packed);
  }

  const plain = yield* plainFile(unreadyFile(folder, file, version));

  return yield* withinLimit(Struct.pick(plain, ['file', 'name', 'size']));
});
