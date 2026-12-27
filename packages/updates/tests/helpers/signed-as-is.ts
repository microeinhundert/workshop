import { Effect, Schema } from 'effect';
import { Signature } from 'effect/crypto';

import { readSigningKey } from '#src/features/version-list/lib/signing-key.ts';
import type { Product } from '#src/features/version-list/model/product.ts';
import { listBytes, SignedVersionList, versionListOf } from '#src/features/version-list/model/version-list.ts';
import type { Version } from '#src/features/version-list/model/version.ts';

/**
 * Writes the file at the address of the list.
 */
const encodeSignedList = Schema.encodeEffect(SignedVersionList);

/**
 * Signs a list of Versions as they are, with the private key of a file, as a source would that lists what the signing
 * command refuses. It gives the text of the file at the address of the list.
 */
export const signedAsIs = Effect.fnUntraced(function* <Listed extends Version>({ version }: Product<Listed>, keyFile: string, versions: readonly Listed[]) {
  const signature = yield* Signature.Signature;
  const key = yield* readSigningKey(keyFile);

  const list = yield* Schema.encodeEffect(versionListOf(version))({
    versions,
  });

  const signed = yield* signature.sign(key, listBytes(list));

  return yield* encodeSignedList({
    list,
    signature: signed,
  });
});
