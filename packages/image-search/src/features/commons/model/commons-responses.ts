import { Schema } from 'effect';

/**
 * One field of a file's extended metadata, as the Commons API writes it: its value, which may hold markup, and the
 * source it was read from.
 */
const CommonsMetadataFieldSchema = Schema.Struct({
  source: Schema.optionalKey(Schema.String),
  value: Schema.Unknown,
});

/**
 * One field of a file's common metadata (the file's own EXIF, IPTC and XMP), by name.
 */
const CommonsFileMetadataSchema = Schema.Struct({
  name: Schema.String,
  value: Schema.Unknown,
});

/**
 * What Commons answers about one file (`prop=imageinfo`): the original's size, media type and address, the page that
 * describes it, the preview it rendered, its extended metadata and its common metadata. The upload `timestamp` is not
 * read, since it is no capture date.
 */
export const CommonsImageInfoSchema = Schema.Struct({
  commonmetadata: CommonsFileMetadataSchema.pipe(Schema.Array, Schema.optionalKey),
  descriptionurl: Schema.String,
  extmetadata: Schema.optionalKey(Schema.Record(Schema.String, CommonsMetadataFieldSchema)),
  height: Schema.Int,
  mime: Schema.String,
  thumbheight: Schema.optionalKey(Schema.Int),
  thumburl: Schema.optionalKey(Schema.String),
  thumbwidth: Schema.optionalKey(Schema.Int),
  url: Schema.String,
  width: Schema.Int,
});

/**
 * What Commons answers about one file, as {@link CommonsImageInfoSchema} decodes it.
 */
export type CommonsImageInfo = typeof CommonsImageInfoSchema.Type;

/**
 * One file page a search found: its stable page id, its title, its place among the search's results and its file's
 * information, which a batch may leave for the continuation.
 */
export const CommonsPageSchema = Schema.Struct({
  imageinfo: CommonsImageInfoSchema.pipe(Schema.Array, Schema.optionalKey),
  index: Schema.optionalKey(Schema.Int),
  pageid: Schema.Int.check(Schema.isGreaterThan(0)),
  title: Schema.String,
});

/**
 * One file page a search found, as {@link CommonsPageSchema} decodes it.
 */
export type CommonsPage = typeof CommonsPageSchema.Type;

/**
 * A continuation parameter, which Commons writes as text or as a number.
 */
const ContinuationValueSchema = Schema.Union([Schema.String, Schema.Finite]);

/**
 * The Commons API's answer to a file search with file information: the pages found, where the results continue (the two parameters a search continues with), or
 * the error it reports instead.
 */
export const CommonsSearchResponseSchema = Schema.Struct({
  continue: Schema.optionalKey(
    Schema.Struct({
      continue: ContinuationValueSchema,
      gsroffset: Schema.optionalKey(ContinuationValueSchema),
    }),
  ),
  error: Schema.optionalKey(
    Schema.Struct({
      code: Schema.String,
    }),
  ),
  query: Schema.optionalKey(
    Schema.Struct({
      pages: Schema.Array(CommonsPageSchema),
    }),
  ),
});

/**
 * The Commons API's answer to a file search, as {@link CommonsSearchResponseSchema} decodes it.
 */
export type CommonsSearchResponse = typeof CommonsSearchResponseSchema.Type;
