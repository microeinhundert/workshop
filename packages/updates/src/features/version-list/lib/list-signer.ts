import { filesBelow } from '@microeinhundert/effect-kit';
import { ByteSize, Effect, FileSystem, Number, Option, Path, Schema, Struct } from 'effect';
import { Signature } from 'effect/crypto';

import { readSigningKey } from '#src/features/version-list/lib/signing-key.ts';
import type { NamedVersion, Product } from '#src/features/version-list/model/product.ts';
import { refused } from '#src/features/version-list/model/signing-failures.ts';
import { listBytes, SignedVersionList, versionListOf } from '#src/features/version-list/model/version-list.ts';
import type { InnerPath, Version } from '#src/features/version-list/model/version.ts';
import { holdsFile, unpackArchive } from '#src/shared/api/archive-unpacking.ts';
import { fileSha256 } from '#src/shared/api/file-digest.ts';

/**
 * Writes the file at the address of the list.
 */
const encodeSignedList = Schema.encodeEffect(SignedVersionList);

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
 * Unpacks an archive as the app that takes it will, and gives the size of what it holds. It fails where that app would
 * refuse the archive.
 */
const unpackedSizeOf = Effect.fnUntraced(function* (file: string, executable: InnerPath) {
  const fileSystem = yield* FileSystem.FileSystem;
  const folder = yield* fileSystem.makeTempDirectoryScoped();

  yield* Effect.mapError(unpackArchive(file, folder), refused(`${file} cannot be unpacked`));

  if (!(yield* holdsFile(folder, executable))) {
    return yield* refused(`${file} holds no ${executable}`)(undefined);
  }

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
 * Makes the signer of a product's Version list. It signs a list that names one Version, with the private key of a file,
 * and gives the text of the file to publish. The size, the unpacked size and the hash are read off the archive. Make it
 * once, in a module constant.
 */
export const listSigner = <Listed extends Version>(product: Product<Listed>) => {
  // Reads the product's Version out of what a person names and what the archive says: no type tells that they make one.
  const readVersion = Schema.decodeUnknownEffect(Schema.toType(product.version));
  const encodeList = Schema.encodeEffect(versionListOf(product.version));

  return Effect.fn('signVersion')(function* (keyFile: string, named: NamedVersion<Listed>, archive: PackedArchive) {
    const signature = yield* Signature.Signature;
    const key = yield* readSigningKey(keyFile);
    const described = yield* describeArchive(archive, product.executableOf(named));
    const version = yield* readVersion(Struct.assign(named, described));

    const list = yield* encodeList({
      versions: [version],
    });

    const signed = yield* signature.sign(key, listBytes(list));

    return yield* encodeSignedList({
      list,
      signature: signed,
    });
  });
};
