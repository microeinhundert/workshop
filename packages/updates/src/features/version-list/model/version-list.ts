import { Schema } from 'effect';

import type { Version } from '#src/features/version-list/model/version.ts';

/**
 * The number of a Version list, which grows by one with each signing. An app that has accepted a list refuses every
 * one with a lower number, so that nobody brings back a Version by sending an older list again.
 */
export const ListSequence = Schema.Int.check(Schema.isGreaterThan(0));

/**
 * The Version list of a product: what a signature covers.
 */
export interface VersionList<Listed extends Version> {
  /**
   * The identifier of the product, so that no list of one product is taken for another's that has the same key.
   */
  readonly product: string;
  readonly sequence: number;
  /**
   * Every Version that can be downloaded, in no order.
   */
  readonly versions: readonly Listed[];
}

/**
 * The Version list of a product, as the text a signature covers, by the schema of the product's Version. Apps that are
 * out there read this form, so it only ever gains fields that an older reader can pass over.
 */
export const versionListOf = <Listed extends Version>(version: Schema.Codec<Listed, unknown>) => {
  return Schema.fromJsonString(
    Schema.Struct({
      product: Schema.String,
      sequence: ListSequence,
      versions: Schema.Array(version),
    }),
  );
};

/**
 * The text of a list, read only as far as to tell which product it is of: another product's Versions have other fields.
 */
export const ListedProduct = Schema.fromJsonString(
  Schema.Struct({
    product: Schema.String,
  }),
);

/**
 * The file at the address of the list: the list as text, and the Ed25519 signatures of
 * exactly that text, each with the public key it is by. The text is carried whole, so
 * no two programs can write the same list in two ways and disagree about its signature.
 */
export const SignedVersionList = Schema.fromJsonString(
  Schema.Struct({
    list: Schema.String,
    signatures: Schema.Array(
      Schema.Struct({
        /**
         * The public key in Base64. It only says which key to check with: nobody trusts a key because a list names it.
         */
        key: Schema.String,
        signature: Schema.Uint8ArrayFromBase64,
      }),
    ),
  }),
);

/**
 * Encodes text as UTF-8.
 */
const UTF8 = new TextEncoder();

/**
 * The bytes of a Version list that its signatures cover.
 */
export const listBytes = (list: string) => {
  return UTF8.encode(list);
};
