import { Schema } from 'effect';

/**
 * The protected paths' file: the globs of the paths that need the owner's approval.
 */
export const ProtectedPathsSchema = Schema.Struct({
  paths: Schema.Array(Schema.String),
});

/**
 * Decodes the protected paths' file.
 */
export const decodeProtectedPaths = Schema.decodeUnknownEffect(ProtectedPathsSchema);
