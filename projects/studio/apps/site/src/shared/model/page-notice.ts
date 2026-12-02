import { Schema } from 'effect';

/**
 * A message a page shows about its state, with whether it reports a failure.
 */
export const PageNoticeSchema = Schema.Struct({
  failed: Schema.Boolean,
  message: Schema.String,
});

/**
 * A message a page shows about its state, with whether it reports a failure.
 */
export type PageNotice = typeof PageNoticeSchema.Type;
