import { Schema } from 'effect';

/**
 * Where a Flickr search continues: the number of the next page of its results, which the next request asks for.
 */
export const FlickrContinuationSchema = Schema.Struct({
  page: Schema.String.check(Schema.isPattern(/^[1-9][0-9]{0,3}$/u)),
});

/**
 * Where a Flickr search continues, as {@link FlickrContinuationSchema} decodes it.
 */
export type FlickrContinuation = typeof FlickrContinuationSchema.Type;
