import { Schema } from 'effect';

/**
 * The longest parameter of a Commons continuation accepted, so that every provider's position fits one search cursor.
 */
const MAX_PARAMETER_LENGTH = 512;

/**
 * Where a Commons search continues: the only two parameters Commons continues a `generator=search` with, which the
 * next request passes back as they were given.
 */
export const CommonsContinuationSchema = Schema.Struct({
  continue: Schema.String.check(Schema.isMaxLength(MAX_PARAMETER_LENGTH)),
  gsroffset: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(MAX_PARAMETER_LENGTH))),
});

/**
 * Where a Commons search continues, as {@link CommonsContinuationSchema} decodes it.
 */
export type CommonsContinuation = typeof CommonsContinuationSchema.Type;
