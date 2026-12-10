import { pipe, Schema, String } from 'effect';

/**
 * A glob of the protected paths: not empty and not starting with `!`, which Effect's `Glob` reads as text (an empty
 * glob matches only an empty path, `!x` only a path that starts with `!`), so either would protect nothing without a
 * word.
 */
const ProtectedGlobSchema = Schema.NonEmptyString.check(
  Schema.makeFilter((glob) => {
    return !pipe(glob, String.startsWith('!')) || 'is a negation, which a glob of Effect does not support and would protect nothing';
  }),
);

/**
 * The protected paths' file: the globs of the paths that need the owner's approval.
 */
export const ProtectedPathsSchema = Schema.Struct({
  paths: Schema.Array(ProtectedGlobSchema),
});

/**
 * Decodes the protected paths' file.
 */
export const decodeProtectedPaths = Schema.decodeUnknownEffect(ProtectedPathsSchema);
