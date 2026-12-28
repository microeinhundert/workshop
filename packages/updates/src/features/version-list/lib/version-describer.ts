import { filesBelow } from '@microeinhundert/effect-kit';
import { Array, ByteSize, Effect, FileSystem, Number, Option, Path, pipe, Schema, String, Struct } from 'effect';

import type { NamedVersion, Product } from '#src/features/version-list/model/product.ts';
import { refused } from '#src/features/version-list/model/signing-failures.ts';
import type { InnerPath, Version } from '#src/features/version-list/model/version.ts';
import { AppSeal } from '#src/shared/api/app-seal.ts';
import { holdsFile, unpackArchive } from '#src/shared/api/archive-unpacking.ts';
import { fileSha256 } from '#src/shared/api/file-digest.ts';

/**
 * The archive of a Version, as a person tells of it.
 */
interface PackedArchive {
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
 * Unpacks an archive as the app that takes it will, and gives the size of what it holds. It fails where that app would
 * refuse the archive, or the Mac the app inside it.
 */
const unpackedSizeOf = Effect.fnUntraced(function* (file: string, executable: InnerPath) {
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

  return yield* sizeBelow(folder);
}, Effect.scoped);

/**
 * What a list says of an archive, with what is read off its file here. Nothing is asked of the address the archive is
 * published at.
 */
const describeArchive = Effect.fnUntraced(function* ({ address, file }: PackedArchive, executable: InnerPath) {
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

  const unpackedSize = yield* unpackedSizeOf(file, executable);
  const { size } = yield* fileSystem.stat(file);
  const sha256 = yield* fileSha256(file);

  return {
    archive,
    sha256,
    size: ByteSize.toNumberUnsafe(size),
    unpackedSize,
  };
});

/**
 * Makes what describes a packaged Version of a product as a list does: what a person names of it, with the size, the
 * unpacked size and the hash read off the archive. Make it once, in a module constant.
 */
export const versionDescriber = <Listed extends Version>(product: Product<Listed>) => {
  // Reads the product's Version out of what a person names and what the archive says: no type tells that they make one.
  const readVersion = Schema.decodeUnknownEffect(Schema.toType(product.version));

  return Effect.fn('describeVersion')(function* (named: NamedVersion<Listed>, archive: PackedArchive) {
    const described = yield* describeArchive(archive, product.executableOf(named));

    return yield* readVersion(Struct.assign(named, described));
  });
};
