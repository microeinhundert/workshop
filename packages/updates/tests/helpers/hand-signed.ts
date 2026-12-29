import { encodeJson, type WireArguments } from '@microeinhundert/test-kit';
import { Effect, String } from 'effect';
import { Signature } from 'effect/crypto';
import { Base64 } from 'effect/encoding';

import { InnerPath, Platform, VersionNumber } from '#src/features/version-list/model/version.ts';

/**
 * What every Version says, as a list names it.
 */
export const COMMON = {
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
export const LISTED = {
  ...COMMON,
  program: InnerPath.make('Viewer.app/Contents/MacOS/Viewer'),
  protocol: 3,
};

/**
 * What the list of the viewer says beside its Versions, as its file does.
 */
export const VIEWER_LIST = {
  product: 'invalid.example.viewer',
  sequence: 7,
};

/**
 * A new key pair: the private key, and the public key as bytes and as the text a signature names it by.
 */
export const newKey = Effect.gen(function* () {
  const signature = yield* Signature.Signature;
  const { privateKey, publicKey } = yield* signature.generateKeyPair(Signature.ed25519);
  const publicBytes = yield* Signature.toBytes(publicKey);

  return {
    name: Base64.encode(publicBytes),
    privateKey,
    publicBytes,
  };
});

/**
 * A key pair of a test.
 */
type TestKey = Effect.Success<typeof newKey>;

/**
 * The signature of a list's text by a key, as the file at the address of the list
 * holds it. It is made with Effect's own signatures, not with this package's signing.
 */
export const signatureBy = Effect.fnUntraced(function* ({ name, privateKey }: TestKey, list: string) {
  const signature = yield* Signature.Signature;
  const signed = yield* signature.sign(privateKey, new TextEncoder().encode(list));

  return {
    key: name,
    signature: Base64.encode(signed),
  };
});

/**
 * The text of the file at the address of a list that some keys have signed, whatever the list says.
 */
export const handSigned = Effect.fnUntraced(function* (content: WireArguments, keys: readonly TestKey[]) {
  const list = yield* encodeJson(content);

  const signatures = yield* Effect.forEach(
    keys,
    (key) => {
      return signatureBy(key, list);
    },
    {
      concurrency: 1,
    },
  );

  const text = yield* encodeJson({
    list,
    signatures,
  });

  return {
    list,
    signatures,
    text,
  };
});
