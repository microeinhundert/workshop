import { Schema } from 'effect';

/**
 * The longest parameter of a Commons continuation accepted, so that every provider's position provably fits one search
 * cursor (4096 characters of base64url): a JSON character takes at most 6 bytes (`\u00XX`), so two parameters of 200
 * characters take at most 2 400 bytes, the rest of both providers' positions under 100 more, and base64url makes
 * 2 500 bytes 3 334 characters.
 */
const MAX_PARAMETER_LENGTH = 200;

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
