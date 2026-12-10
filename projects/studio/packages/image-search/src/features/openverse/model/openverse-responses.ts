import { Schema } from 'effect';

/**
 * A text the Openverse API leaves empty with `null`.
 */
const NullableText = Schema.String.pipe(Schema.NullOr);

/**
 * A whole number the Openverse API leaves empty with `null`.
 */
const NullableInt = Schema.Int.pipe(Schema.NullOr);

/**
 * A tag Openverse gives an image: its name.
 */
const OpenverseTagSchema = Schema.Struct({
  name: Schema.String,
});

/**
 * The id Openverse gives an image: a UUID.
 */
const OpenverseImageIdSchema = Schema.String.check(Schema.isUUID()).pipe(Schema.brand('OpenverseImageId'));

/**
 * One image of an Openverse search, with the fields the finder reads. `indexed_on`, the time Openverse indexed the
 * image, is left out on purpose: it is no capture date.
 */
export const OpenverseImageSchema = Schema.Struct({
  attribution: Schema.optionalKey(NullableText),
  creator: Schema.optionalKey(NullableText),
  filesize: Schema.optionalKey(NullableInt),
  filetype: Schema.optionalKey(NullableText),
  foreign_landing_url: Schema.String,
  height: Schema.optionalKey(NullableInt),
  id: OpenverseImageIdSchema,
  license: Schema.String,
  license_url: Schema.optionalKey(NullableText),
  license_version: Schema.optionalKey(NullableText),
  source: Schema.optionalKey(NullableText),
  tags: OpenverseTagSchema.pipe(Schema.Array, Schema.NullOr, Schema.optionalKey),
  thumbnail: Schema.optionalKey(NullableText),
  title: Schema.optionalKey(NullableText),
  url: Schema.optionalKey(NullableText),
  width: Schema.optionalKey(NullableInt),
});

/**
 * One image of an Openverse search, as {@link OpenverseImageSchema} decodes it.
 */
export type OpenverseImage = typeof OpenverseImageSchema.Type;

/**
 * An Openverse search's answer: the page it answers, how many pages the search has, and its images, each left as it
 * came so that one the finder cannot read is counted instead of failing the whole page.
 */
export const OpenverseSearchResponseSchema = Schema.Struct({
  page: Schema.Int,
  page_count: Schema.Int,
  results: Schema.Array(Schema.Unknown),
});

/**
 * An Openverse search's answer, as {@link OpenverseSearchResponseSchema} decodes it.
 */
export type OpenverseSearchResponse = typeof OpenverseSearchResponseSchema.Type;

/**
 * The answer of Openverse's token endpoint: the bearer token of the client credentials.
 */
export const OpenverseTokenResponseSchema = Schema.Struct({
  access_token: Schema.Redacted(Schema.NonEmptyString),
  expires_in: Schema.Int,
});

/**
 * The answer of Openverse's token endpoint, as {@link OpenverseTokenResponseSchema} decodes it.
 */
export type OpenverseTokenResponse = typeof OpenverseTokenResponseSchema.Type;
