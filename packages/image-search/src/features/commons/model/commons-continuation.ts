import { Schema } from 'effect';

/**
 * Where a Commons search continues: the only two parameters Commons continues a `generator=search` with, which the
 * next request passes back as they were given.
 */
export const CommonsContinuationSchema = Schema.Struct({
  continue: Schema.String,
  gsroffset: Schema.optionalKey(Schema.String),
});

/**
 * Where a Commons search continues, as {@link CommonsContinuationSchema} decodes it.
 */
export type CommonsContinuation = typeof CommonsContinuationSchema.Type;
