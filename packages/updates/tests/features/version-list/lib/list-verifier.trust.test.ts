import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { thrownText } from '@microeinhundert/effect-kit';
import { encodeJson } from '@microeinhundert/test-kit';
import { Array, Effect, Layer, Option, Schema, Struct } from 'effect';
import { SecureRandom, Signature } from 'effect/crypto';
import { Base64 } from 'effect/encoding';

import { listVerifier } from '#src/features/version-list/lib/list-verifier.ts';
import { ListUnsigned, SourceFault, VersionListUntrusted } from '#src/features/version-list/model/source-failures.ts';
import { PLAYER, VIEWER } from '#tests/helpers/example-products.ts';
import { COMMON, handSigned, LISTED, newKey, signatureBy, VIEWER_LIST } from '#tests/helpers/hand-signed.ts';

/**
 * Reads the Version list of the viewer.
 */
const readViewerList = listVerifier(VIEWER);

/**
 * Reads the Version list of the player, whose Versions have no fields of their own.
 */
const readPlayerList = listVerifier(PLAYER);

/**
 * What the list of the viewer says.
 */
const CONTENT = {
  ...VIEWER_LIST,
  versions: [LISTED],
};

/**
 * A place in some bytes, as a part of their length.
 */
const Place = Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0), Schema.isLessThan(1));

/**
 * What a byte is changed by, which is never nothing.
 */
const Change = Schema.Int.check(Schema.isGreaterThan(0), Schema.isLessThan(256));

/**
 * What a reading fails with where the list is of the product with this identifier and not of the one that is read.
 */
const ofAnother = (product: string) => {
  return VersionListUntrusted.make({
    cause: SourceFault.make({
      message: `The list is of another product. It names ${product}.`,
    }),
  });
};

/**
 * What a reading fails with where no trusted key has signed the list as it is.
 */
const notSigned = () => {
  return VersionListUntrusted.make({
    cause: ListUnsigned.make({
      message: 'No trusted key has signed the list as it is.',
    }),
  });
};

/**
 * Some bytes with one of them changed.
 */
const withChange = (bytes: Uint8Array, place: number, change: number) => {
  const index = Math.floor(place * bytes.length);

  return bytes.with(index, ((bytes[index] ?? 0) + change) % 256);
};

layer(Signature.layerWebCrypto.pipe(Layer.provide(SecureRandom.layerWebCrypto)))('What makes a Version list trusted', (it) => {
  it.effect.each([
    {
      signer: 'the key in use',
      signs: 0,
    },
    {
      signer: 'the spare one',
      signs: 1,
    },
  ])('is one signature by one of the trusted keys, here $signer', ({ signs }) => {
    return Effect.gen(function* () {
      const keys = [yield* newKey, yield* newKey];
      const { text } = yield* handSigned(CONTENT, Option.toArray(Array.get(keys, signs)));
      const list = yield* readViewerList(text, Array.map(keys, Struct.get('publicBytes')));

      deepStrictEqual(list, CONTENT);
    });
  });

  it.effect('is enough beside a signature by a key nobody knows', () => {
    return Effect.gen(function* () {
      const stranger = yield* newKey;
      const key = yield* newKey;
      const { text } = yield* handSigned(CONTENT, [stranger, key]);
      const list = yield* readViewerList(text, [key.publicBytes]);

      deepStrictEqual(list, CONTENT);
    });
  });

  it.effect('is enough beside a trusted key that no signature can be by', () => {
    return Effect.gen(function* () {
      const key = yield* newKey;
      const { list, signatures } = yield* handSigned(CONTENT, [key]);

      // These bytes are as long as a key and no point of its curve.
      const noKey = Uint8Array.from(Array.replicate(2, 32));

      const text = yield* encodeJson({
        list,
        signatures: Array.prepend(signatures, {
          key: Base64.encode(noKey),
          signature: Base64.encode(new Uint8Array(64)),
        }),
      });

      const read = yield* readViewerList(text, [noKey, key.publicBytes]);

      deepStrictEqual(read, CONTENT);
    });
  });

  it.effect('is not a signature by another key, even where it names a trusted one', () => {
    return Effect.gen(function* () {
      const key = yield* newKey;
      const stranger = yield* newKey;

      const { list, text } = yield* handSigned(CONTENT, [stranger]);
      const posing = yield* signatureBy(stranger, list);

      const posed = yield* encodeJson({
        list,
        signatures: [
          {
            ...posing,
            key: key.name,
          },
        ],
      });

      const failures = yield* Effect.forEach(
        [text, posed],
        (file) => {
          return Effect.flip(readViewerList(file, [key.publicBytes]));
        },
        {
          concurrency: 1,
        },
      );

      deepStrictEqual(failures, [notSigned(), notSigned()]);
    });
  });

  it.effect('is not a list without a signature', () => {
    return Effect.gen(function* () {
      const key = yield* newKey;
      const { text } = yield* handSigned(CONTENT, []);
      const failure = yield* Effect.flip(readViewerList(text, [key.publicBytes]));

      deepStrictEqual(failure, notSigned());
    });
  });

  it.effect.prop('is gone with any change of one byte, of the list or of its signature', [Place, Change, Schema.Boolean], ([place, change, isOfList]) => {
    return Effect.gen(function* () {
      const key = yield* newKey;
      const signed = yield* handSigned(CONTENT, [key]);
      const signature = yield* Effect.fromResult(Base64.decode(signed.signatures[0]?.signature ?? ''));
      const list = new TextEncoder().encode(signed.list);

      const text = yield* encodeJson({
        list: isOfList ? new TextDecoder().decode(withChange(list, place, change)) : signed.list,
        signatures: [
          {
            key: key.name,
            signature: Base64.encode(isOfList ? signature : withChange(signature, place, change)),
          },
        ],
      });

      const failure = yield* Effect.flip(readViewerList(text, [key.publicBytes]));

      deepStrictEqual(failure, notSigned());
    });
  });

  it.effect('is missing before anything of the list is read', () => {
    return Effect.gen(function* () {
      const key = yield* newKey;
      const { signatures } = yield* handSigned(CONTENT, [key]);

      const text = yield* encodeJson({
        list: 'no list',
        signatures,
      });

      const failure = yield* Effect.flip(readViewerList(text, [key.publicBytes]));

      deepStrictEqual(failure, notSigned());
    });
  });

  it.effect('is missing in a file that is no signed list', () => {
    return Effect.gen(function* () {
      const key = yield* newKey;
      const failure = yield* Effect.flip(readViewerList('<html></html>', [key.publicBytes]));

      assert.strictEqual(failure._tag, 'VersionListUntrusted');
      assert.include(thrownText(failure.cause), 'JSON');
    });
  });

  it.effect('is missing where the trusted key is none', () => {
    return Effect.gen(function* () {
      const key = yield* newKey;
      const { text } = yield* handSigned(CONTENT, [key]);
      const failure = yield* Effect.flip(readViewerList(text, [new Uint8Array(3)]));

      assert.strictEqual(failure._tag, 'VersionListUntrusted');
    });
  });

  it.effect('is for one product alone, whatever the Versions of the other say', () => {
    return Effect.gen(function* () {
      const key = yield* newKey;
      const ofViewer = yield* handSigned(CONTENT, [key]);

      const ofPlayer = yield* handSigned(
        {
          product: 'invalid.example.player',
          sequence: 7,
          versions: [COMMON],
        },
        [key],
      );

      const asPlayer = yield* Effect.flip(readPlayerList(ofViewer.text, [key.publicBytes]));
      const asViewer = yield* Effect.flip(readViewerList(ofPlayer.text, [key.publicBytes]));

      deepStrictEqual([asPlayer, asViewer], [ofAnother('invalid.example.viewer'), ofAnother('invalid.example.player')]);
    });
  });
});
