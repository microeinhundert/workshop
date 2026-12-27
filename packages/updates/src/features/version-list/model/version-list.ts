import { Schema } from 'effect';

import type { Version } from '#src/features/version-list/model/version.ts';

/**
 * The Version list of a product, as the text a signature covers, by the schema of the product's Version.
 */
export const versionListOf = <Listed extends Version>(version: Schema.Codec<Listed, unknown>) => {
  return Schema.fromJsonString(
    Schema.Struct({
      versions: Schema.Array(version),
    }),
  );
};

/**
 * The file at the address of the list: the list as text, and the Ed25519 signature of exactly that text. The text is
 * carried whole, so no two programs can write the same list in two ways and disagree about its signature.
 */
export const SignedVersionList = Schema.fromJsonString(
  Schema.Struct({
    list: Schema.String,
    signature: Schema.Uint8ArrayFromBase64,
  }),
);

/**
 * Encodes text as UTF-8.
 */
const UTF8 = new TextEncoder();

/**
 * The bytes of a Version list that its signature covers.
 */
export const listBytes = (list: string) => {
  return UTF8.encode(list);
};
