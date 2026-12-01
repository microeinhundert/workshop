import { Schema } from 'effect';

/**
 * How far the photograph can be taken as unprocessed, from the evidence the provider holds: the creator's own statement
 * of straight out of camera (never verified), no guarantee, edited, heavily processed, stylized, AI-generated, or
 * unknown without evidence.
 */
export const AuthenticityStatusSchema = Schema.Literals(['creator-declared-sooc', 'no-guarantee', 'edited', 'heavily-processed', 'stylized', 'ai-generated', 'unknown']);

/**
 * How far the photograph can be taken as unprocessed, as {@link AuthenticityStatusSchema} decodes it.
 */
export type AuthenticityStatus = typeof AuthenticityStatusSchema.Type;

/**
 * The status and the short English evidence strings that explain it to the user, strongest first.
 */
export const SnapshotAuthenticitySchema = Schema.Struct({
  reasons: Schema.Array(Schema.String),
  status: AuthenticityStatusSchema,
});

/**
 * The status and its evidence, as {@link SnapshotAuthenticitySchema} decodes it.
 */
export type SnapshotAuthenticity = typeof SnapshotAuthenticitySchema.Type;
