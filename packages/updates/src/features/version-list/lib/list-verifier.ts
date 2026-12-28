import { Array, Effect, Option, Schema } from 'effect';
import { Signature } from 'effect/crypto';
import { Base64 } from 'effect/encoding';

import type { Product } from '#src/features/version-list/model/product.ts';
import { ListUnsigned, SourceFault, VersionListUntrusted } from '#src/features/version-list/model/source-failures.ts';
import { listBytes, ListedProduct, SignedVersionList, type VersionList, versionListOf } from '#src/features/version-list/model/version-list.ts';
import type { Version } from '#src/features/version-list/model/version.ts';

/**
 * Reads the file at the address of the list.
 */
const decodeSigned = Schema.decodeEffect(SignedVersionList);

/**
 * Reads which product a list is of.
 */
const decodeProduct = Schema.decodeEffect(ListedProduct);

/**
 * Turns what is wrong with a list into the failure of its reading.
 */
const untrusted = (cause: unknown) => {
  return VersionListUntrusted.make({
    cause,
  });
};

/**
 * The failure of a list that is refused for a reason this package finds itself, said in words.
 */
export const refusedList = (message: string) => {
  return untrusted(
    SourceFault.make({
      message,
    }),
  );
};

/**
 * Whether one of the trusted keys has signed a list as it is. A signature by any other key counts for nothing, whatever
 * it says.
 */
const isTrusted = Effect.fnUntraced(function* ({ list, signatures }: typeof SignedVersionList.Type, publicKeys: readonly Uint8Array[]) {
  const signature = yield* Signature.Signature;

  const holding = yield* Effect.findFirst(
    signatures,
    Effect.fnUntraced(function* ({ key, signature: signed }) {
      const trusted = Array.findFirst(publicKeys, (publicKey) => {
        return Base64.encode(publicKey) === key;
      });

      if (Option.isNone(trusted)) {
        return false;
      }

      const publicKey = yield* Signature.publicKey(Signature.ed25519, trusted.value);

      return yield* signature.verify(publicKey, signed, listBytes(list));
    }),
  );

  return Option.isSome(holding);
});

/**
 * Makes the reader of a product's signed Version list. It takes the text of the file and the public keys it trusts, of
 * which one has to have signed the list, and gives the list. Nothing of the list is read before a signature holds, and
 * no Version before the list is known to be the product's. Make it once, in a module constant.
 */
export const listVerifier = <Listed extends Version>({ identifier, version }: Pick<Product<Listed>, 'identifier' | 'version'>) => {
  const decodeList = Schema.decodeEffect(versionListOf(version));

  return Effect.fnUntraced(function* (text: string, publicKeys: readonly Uint8Array[]) {
    const signed = yield* Effect.mapError(decodeSigned(text), untrusted);

    if (!(yield* Effect.mapError(isTrusted(signed, publicKeys), untrusted))) {
      return yield* untrusted(
        ListUnsigned.make({
          message: 'No trusted key has signed the list as it is.',
        }),
      );
    }

    const { product } = yield* Effect.mapError(decodeProduct(signed.list), untrusted);

    if (product !== identifier) {
      return yield* refusedList(`The list is of another product. It names ${product}.`);
    }

    const list: VersionList<Listed> = yield* Effect.mapError(decodeList(signed.list), untrusted);

    return list;
  });
};
