import { filesBelow } from '@microeinhundert/effect-kit';
import { Array, ByteSize, Effect, FileSystem, Number, Option, Path, pipe, String, Struct } from 'effect';

import { refused } from '#src/features/version-list/model/signing-failures.ts';
import type { InnerPath } from '#src/features/version-list/model/version.ts';
import { AppSeal } from '#src/shared/api/app-seal.ts';
import { holdsFile, unpackArchive } from '#src/shared/api/archive-unpacking.ts';
import { fileSha256 } from '#src/shared/api/file-digest.ts';

/**
 * The archive of a Version, as a person tells of it.
 */
export interface PackedArchive {
  /**
   * Where the archive is published, none where it lies beside the list under the name of its file.
   */
  readonly address: Option.Option<URL>;
  /**
   * The file of the archive.
   */
  readonly file: string;
}

/**
 * What is looked for in an archive.
 */
interface ArchiveContent<Found, Failure, Requirements> {
  /**
   * The program that has to be in it.
   */
  readonly executable: InnerPath;
  /**
   * Reads what else a list says of it off the folder it is unpacked in, which is gone afterwards.
   */
  readonly inspect: (folder: string) => Effect.Effect<Found, Failure, Requirements>;
}

/**
 * How many bytes the files below a folder have together.
 */
const sizeBelow = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const files = yield* filesBelow(folder);

  const sizes = yield* Effect.forEach(
    files,
    (file) => {
      return Effect.map(fileSystem.stat(path.join(folder, file)), ({ size }) => {
        return ByteSize.toNumberUnsafe(size);
      });
    },
    {
      concurrency: 1,
    },
  );

  return Number.sumAll(sizes);
});

/**
 * The app of macOS a program lies in, from the start of its path; none where it lies in no app.
 */
const bundleOf = (executable: InnerPath) => {
  return pipe(executable, String.match(/^.*?\.app(?=\/)/u), Option.flatMap(Array.head));
};

/**
 * The command that packs an app so that its seal holds once it is unpacked: the extended attributes a Mac keeps beside
 * some files would break it.
 */
const packingCommand = (archive: string, bundle: string) => {
  return `tar --no-xattrs --no-mac-metadata -czf '${archive}' '${Array.headNonEmpty(String.split(bundle, '/'))}'`;
};

/**
 * Checks the seal of the app of macOS that an unpacked archive holds, where its program lies in one. A Mac opens no
 * downloaded app whose seal is broken, and says to nobody but the person in front of it.
 */
const checkSealed = Effect.fnUntraced(function* (file: string, folder: string, bundle: string) {
  const path = yield* Path.Path;
  const appSeal = yield* AppSeal;

  yield* appSeal.check(path.join(folder, bundle)).pipe(
    Effect.catchTags({
      SealBroken: (error) => {
        return refused(`${file} holds a ${bundle} whose seal does not hold: ${error.message}. Sign the app, and pack it from the folder it lies in without its extended attributes: ${packingCommand(path.basename(file), bundle)}`)(error);
      },
      SealUnchecked: (error) => {
        return refused(`The seal of ${bundle} in ${file} could not be checked: ${error.message}. An app of macOS is signed for on a Mac`)(error);
      },
    }),
  );
});

/**
 * Unpacks an archive as the app that takes it will, and gives the size of what it holds with what is found in it. It
 * fails where that app would refuse the archive, or the Mac the app inside it.
 */
const describeContent = Effect.fnUntraced(function* <Found extends object, Failure, Requirements>(file: string, { executable, inspect }: ArchiveContent<Found, Failure, Requirements>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const folder = yield* fileSystem.makeTempDirectoryScoped();

  yield* Effect.mapError(unpackArchive(file, folder), refused(`${file} cannot be unpacked`));

  if (!(yield* holdsFile(folder, executable))) {
    return yield* refused(`${file} holds no ${executable}`)(undefined);
  }

  yield* Effect.transposeOption(
    Option.map(bundleOf(executable), (bundle) => {
      return checkSealed(file, folder, bundle);
    }),
  );

  const found = yield* inspect(folder);
  const unpackedSize = yield* sizeBelow(folder);

  return Struct.assign(found, {
    unpackedSize,
  });
}, Effect.scoped);

/**
 * What a list says of an archive, with what is read off its file here. Nothing is asked of the address the archive is
 * published at.
 */
export const describeArchive = Effect.fnUntraced(function* <Found extends object, Failure, Requirements>({ address, file }: PackedArchive, content: ArchiveContent<Found, Failure, Requirements>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const archive = Option.match(address, {
    onNone: () => {
      return encodeURIComponent(path.basename(file));
    },
    onSome: ({ href }) => {
      return href;
    },
  });

  const described = yield* describeContent(file, content);
  const { size } = yield* fileSystem.stat(file);
  const sha256 = yield* fileSha256(file);

  return Struct.assign(described, {
    archive,
    sha256,
    size: ByteSize.toNumberUnsafe(size),
  });
});
