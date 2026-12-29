import { Effect, Schema } from 'effect';
import { Signature } from 'effect/crypto';
import { Base64 } from 'effect/encoding';

import type { SigningKey } from '#src/features/version-list/lib/signing-key.ts';
import type { Product } from '#src/features/version-list/model/product.ts';
import { listBytes, SignedVersionList, type VersionList, versionListOf } from '#src/features/version-list/model/version-list.ts';
import type { Version } from '#src/features/version-list/model/version.ts';

/**
 * Writes the file at the address of the list.
 */
const encodeSignedList = Schema.encodeEffect(SignedVersionList);

/**
 * Makes the signer of a product's Version lists. It signs a list with one key, as the list is, and gives the text of
 * the file to publish. Make it once, in a module constant.
 */
export const listSigner = <Listed extends Version>({ identifier, version }: Pick<Product<Listed>, 'identifier' | 'version'>) => {
  const encodeList = Schema.encodeEffect(versionListOf(version));

  return Effect.fn('signVersionList')(function* ({ privateKey, publicKey }: SigningKey, { sequence, versions }: Omit<VersionList<Listed>, 'product'>) {
    const signature = yield* Signature.Signature;

    const list = yield* encodeList({
      product: identifier,
      sequence,
      versions,
    });

    return yield* encodeSignedList({
      list,
      signatures: [
        {
          key: Base64.encode(publicKey),
          signature: yield* signature.sign(privateKey, listBytes(list)),
        },
      ],
    });
  });
};
