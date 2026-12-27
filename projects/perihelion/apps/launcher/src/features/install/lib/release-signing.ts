import { filesBelow } from '@microeinhundert/effect-kit';
import { ByteSize, Effect, FileSystem, Number, Option, Path, Schema, Struct } from 'effect';
import { type CryptoError, Signature } from 'effect/crypto';

import { holdsFile, unpackArchive } from '#src/features/install/api/archive-unpacking.ts';
import { listBytes } from '#src/features/install/model/list-text.ts';
import { SigningRefused } from '#src/features/install/model/signing-failures.ts';
import { SignedReleaseList, StageRelease, StageReleaseList } from '#src/features/install/model/stage-release.ts';
import { fileSha256 } from '#src/shared/api/file-digest.ts';

/**
 * The mode of the file that holds a private key: its owner alone reads and writes it.
 */
const PRIVATE_MODE = 0o600;

/**
 * Writes the bytes of a key as text.
 */
const encodeKey = Schema.encodeEffect(Schema.Uint8ArrayFromBase64);

/**
 * Reads the bytes of a key from the text of a key file, whose line break at the end is not part of it.
 */
const decodeKey = Schema.decodeEffect(Schema.Trim.pipe(Schema.decodeTo(Schema.Uint8ArrayFromBase64)));

/**
 * Checks the size, the hash and the names of a release before they are signed.
 */
const decodeRelease = Schema.decodeEffect(StageRelease);

/**
 * Writes a list of versions as the text a signature covers.
 */
const encodeList = Schema.encodeEffect(StageReleaseList);

/**
 * Writes the file at the address of the list.
 */
const encodeSignedList = Schema.encodeEffect(Schema.fromJsonString(SignedReleaseList));

/**
 * What a person says of a packaged Stage; its size, its unpacked size and its hash are read off the archive.
 */
interface ReleaseDescription extends Pick<StageRelease, 'apiVersion' | 'executable' | 'platform' | 'version'> {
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
 * The refusal that says in words why nothing was signed.
 */
const refused = (message: string) => {
  return (cause: unknown) => {
    return SigningRefused.make({
      cause,
      message,
    });
  };
};

/**
 * Makes an Ed25519 key pair, writes the private key into a new file that only its owner reads, and gives the public key
 * as text. A file that exists already is never written over, since the key in it may be the one the released Launchers
 * trust.
 */
export const createSigningKey = Effect.fn('createSigningKey')(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const signature = yield* Signature.Signature;
  const { privateKey, publicKey } = yield* signature.generateKeyPair(Signature.ed25519);
  const privateBytes = yield* Signature.toBytes(privateKey);
  const privateText = yield* encodeKey(privateBytes);

  yield* fileSystem
    .writeFileString(file, `${privateText}\n`, {
      flag: 'wx',
      mode: PRIVATE_MODE,
    })
    .pipe(
      Effect.catchReason('PlatformError', 'AlreadyExists', (reason) => {
        return Effect.fail(refused(`${file} exists already. Name a file that does not, so that no key is lost`)(reason));
      }),
    );

  const publicBytes = yield* Signature.toBytes(publicKey);

  return yield* encodeKey(publicBytes);
});

/**
 * The refusal of a file that holds no private key. Of what was wrong it keeps the kind alone, since the error may quote
 * the file, which may hold a key all the same.
 */
const refusedKey = (file: string) => {
  return ({ _tag }: CryptoError.CryptoError | Schema.SchemaError) => {
    return refused(`${file} holds no signing key (${_tag})`)(undefined);
  };
};

/**
 * The private key a file holds.
 */
const readSigningKey = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const text = yield* fileSystem.readFileString(file);
  const bytes = yield* Effect.mapError(decodeKey(text), refusedKey(file));

  return yield* Effect.mapError(Signature.privateKey(Signature.ed25519, bytes), refusedKey(file));
});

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
 * Unpacks an archive as the Launcher will, and gives the size of what it holds. It fails where the Launcher would
 * refuse the archive.
 */
const unpackedSizeOf = Effect.fnUntraced(function* ({ executable, file }: ReleaseDescription) {
  const fileSystem = yield* FileSystem.FileSystem;
  const folder = yield* fileSystem.makeTempDirectoryScoped();

  yield* Effect.mapError(unpackArchive(file, folder), refused(`${file} cannot be unpacked`));

  if (!(yield* holdsFile(folder, executable))) {
    return yield* refused(`${file} holds no ${executable}`)(undefined);
  }

  return yield* sizeBelow(folder);
}, Effect.scoped);

/**
 * What the list says of a release, with what is read off its archive here. Nothing is asked of the address the archive
 * is published at.
 */
const describeRelease = Effect.fnUntraced(function* (description: ReleaseDescription) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const archive = Option.match(description.address, {
    onNone: () => {
      return encodeURIComponent(path.basename(description.file));
    },
    onSome: ({ href }) => {
      return href;
    },
  });

  const unpackedSize = yield* unpackedSizeOf(description);
  const { size } = yield* fileSystem.stat(description.file);
  const sha256 = yield* fileSha256(description.file);

  return yield* decodeRelease({
    ...Struct.pick(description, ['apiVersion', 'executable', 'platform', 'version']),
    archive,
    sha256,
    size: ByteSize.toNumberUnsafe(size),
    unpackedSize,
  });
});

/**
 * Signs a list that names one release, with the private key of a file, and gives the text of the file to publish.
 */
export const signRelease = Effect.fn('signRelease')(function* (keyFile: string, description: ReleaseDescription) {
  const signature = yield* Signature.Signature;
  const key = yield* readSigningKey(keyFile);
  const release = yield* describeRelease(description);

  const list = yield* encodeList({
    releases: [release],
  });

  const signed = yield* signature.sign(key, listBytes(list));

  return yield* encodeSignedList({
    list,
    signature: signed,
  });
});
