import { Effect, Schema } from 'effect';
import { Signature } from 'effect/crypto';

import type { Product } from '#src/features/version-list/model/product.ts';
import { SourceFault, VersionListUntrusted } from '#src/features/version-list/model/source-failures.ts';
import { listBytes, SignedVersionList, versionListOf } from '#src/features/version-list/model/version-list.ts';
import type { VersionSource } from '#src/features/version-list/model/version-source.ts';
import type { Version } from '#src/features/version-list/model/version.ts';

/**
 * Reads the file at the address of the list.
 */
const decodeSigned = Schema.decodeEffect(SignedVersionList);

/**
 * Turns what is wrong with a list into the failure of its reading.
 */
const untrusted = (cause: unknown) => {
  return VersionListUntrusted.make({
    cause,
  });
};

/**
 * Makes the reader of a product's signed Version list. It takes the text of the file and the key that has to have
 * signed it, and gives the Versions the list names. Nothing of the list is read before its signature holds. Make it
 * once, in a module constant.
 */
export const listVerifier = <Listed extends Version>({ version }: Pick<Product<Listed>, 'version'>) => {
  const decodeList = Schema.decodeEffect(versionListOf(version));

  return Effect.fnUntraced(function* (text: string, { publicKey }: Pick<VersionSource, 'publicKey'>) {
    const signature = yield* Signature.Signature;
    const signed = yield* Effect.mapError(decodeSigned(text), untrusted);
    const key = yield* Effect.mapError(Signature.publicKey(Signature.ed25519, publicKey), untrusted);
    const isSigned = yield* Effect.mapError(signature.verify(key, signed.signature, listBytes(signed.list)), untrusted);

    if (!isSigned) {
      return yield* untrusted(
        SourceFault.make({
          message: 'The signature is of another key or of another list.',
        }),
      );
    }

    const { versions } = yield* Effect.mapError(decodeList(signed.list), untrusted);

    return versions;
  });
};
