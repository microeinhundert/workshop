import { assert, expectTypeOf, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { thrownText } from '@microeinhundert/effect-kit';
import { encodeJson, type WireArguments } from '@microeinhundert/test-kit';
import { Effect, Layer, Schema, String } from 'effect';
import { SecureRandom, Signature } from 'effect/crypto';

import { listVerifier } from '#src/features/version-list/lib/list-verifier.ts';
import { SourceFault, VersionListUntrusted } from '#src/features/version-list/model/source-failures.ts';
import { InnerPath, Platform, type Version, VersionNumber } from '#src/features/version-list/model/version.ts';
import { PLAYER, VIEWER, type ViewerVersion } from '#tests/helpers/example-products.ts';

/**
 * Reads the Version list of the viewer, whose Versions have fields of their own.
 */
const readViewerList = listVerifier(VIEWER);

/**
 * Reads the Version list of the player, whose Versions have none.
 */
const readPlayerList = listVerifier(PLAYER);

/**
 * Writes the bytes of a signature.
 */
const encodeBytes = Schema.encodeEffect(Schema.Uint8ArrayFromBase64);

/**
 * What every Version says, as a list names it.
 */
const COMMON = {
  archive: 'viewer-1.4.0.tar.gz',
  platform: Platform.make('darwin-arm64'),
  sha256: String.repeat('0', 64),
  size: 10,
  unpackedSize: 20,
  version: VersionNumber.make('1.4.0'),
};

/**
 * What a Version of the viewer says, as a list names it.
 */
const LISTED = {
  ...COMMON,
  program: InnerPath.make('Viewer.app/Contents/MacOS/Viewer'),
  protocol: 3,
};

/**
 * What a reading fails with where the signature does not hold.
 */
const notSigned = () => {
  return VersionListUntrusted.make({
    cause: SourceFault.make({
      message: 'The signature is of another key or of another list.',
    }),
  });
};

/**
 * The text of the file at the address of a list.
 */
const publishedText = Effect.fnUntraced(function* (list: string, signature: Uint8Array) {
  const signatureText = yield* encodeBytes(signature);

  return yield* encodeJson({
    list,
    signature: signatureText,
  });
});

/**
 * A list of one Version signed with a new key: the text of the file at its address, what it was made of, and the key's
 * public half. It is signed with Effect's own signatures, not with this package's signing.
 */
const signedList = Effect.fnUntraced(function* (version: WireArguments) {
  const signature = yield* Signature.Signature;
  const pair = yield* signature.generateKeyPair(Signature.ed25519);
  const publicKey = yield* Signature.toBytes(pair.publicKey);

  const list = yield* encodeJson({
    versions: [version],
  });

  const signed = yield* signature.sign(pair.privateKey, new TextEncoder().encode(list));
  const text = yield* publishedText(list, signed);

  return {
    list,
    publicKey,
    signed,
    text,
  };
});

layer(Signature.layerWebCrypto.pipe(Layer.provide(SecureRandom.layerWebCrypto)))('Reading a signed Version list', (it) => {
  it.effect('gives each Version with the fields the product adds', () => {
    return Effect.gen(function* () {
      const source = yield* signedList(LISTED);
      const versions = yield* readViewerList(source.text, source);

      expectTypeOf(versions).toEqualTypeOf<readonly ViewerVersion[]>();

      deepStrictEqual(versions, [LISTED]);
    });
  });

  it.effect('gives each Version of a product that adds none', () => {
    return Effect.gen(function* () {
      const source = yield* signedList(COMMON);
      const versions = yield* readPlayerList(source.text, source);

      expectTypeOf(versions).toEqualTypeOf<readonly Version[]>();

      deepStrictEqual(versions, [COMMON]);
    });
  });

  it.effect.each([
    {
      field: 'program',
      title: 'without a field the product adds',
      version: COMMON,
    },
    {
      field: 'protocol',
      title: 'with a field of the product that its schema refuses',
      version: {
        ...LISTED,
        protocol: 0,
      },
    },
    {
      field: 'program',
      title: 'whose program lies outside its folder',
      version: {
        ...LISTED,
        program: '../Viewer',
      },
    },
    {
      field: 'sha256',
      title: 'without a field every Version has',
      version: {
        ...LISTED,
        sha256: undefined,
      },
    },
    {
      field: 'version',
      title: 'whose number is no Semantic Version',
      version: {
        ...LISTED,
        version: '1.4',
      },
    },
  ])('trusts no list that names a Version $title', ({ field, version }) => {
    return Effect.gen(function* () {
      const source = yield* signedList(version);
      const failure = yield* Effect.flip(readViewerList(source.text, source));

      assert.strictEqual(failure._tag, 'VersionListUntrusted');
      assert.include(thrownText(failure.cause), `["versions"][0]["${field}"]`);
    });
  });

  it.effect('trusts no list signed with another key', () => {
    return Effect.gen(function* () {
      const { text } = yield* signedList(LISTED);
      const other = yield* signedList(LISTED);
      const failure = yield* Effect.flip(readViewerList(text, other));

      deepStrictEqual(failure, notSigned());
    });
  });

  it.effect('says of a changed list that it is not signed, before it reads what the list holds', () => {
    return Effect.gen(function* () {
      const source = yield* signedList(LISTED);
      const text = yield* publishedText('no list', source.signed);
      const failure = yield* Effect.flip(readViewerList(text, source));

      deepStrictEqual(failure, notSigned());
    });
  });

  it.effect('trusts no file that is no signed list', () => {
    return Effect.gen(function* () {
      const source = yield* signedList(LISTED);
      const failure = yield* Effect.flip(readViewerList('<html></html>', source));

      assert.strictEqual(failure._tag, 'VersionListUntrusted');
      assert.include(thrownText(failure.cause), 'JSON');
    });
  });

  it.effect('trusts no list where the key it is given is none', () => {
    return Effect.gen(function* () {
      const { text } = yield* signedList(LISTED);

      const failure = yield* Effect.flip(
        readViewerList(text, {
          publicKey: new Uint8Array(3),
        }),
      );

      assert.strictEqual(failure._tag, 'VersionListUntrusted');
    });
  });
});
