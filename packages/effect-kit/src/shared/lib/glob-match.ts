import { Array, Glob } from 'effect';

/**
 * Whether a slash-separated path matches at least one of the globs (Effect's `Glob` syntax: `*` and `?` within one
 * segment, a `**` segment across any number of segments, none included, `[…]` classes and `{a,b}` alternatives),
 * compiled once with `dot`, so that wildcards and `**` also see names that start with `.` (`.github`, `.claude`).
 */
export const matchesAnyGlob = (globs: readonly string[]) => {
  const compiled = Array.map(globs, (glob) => {
    return Glob.make(glob, {
      dot: true,
    });
  });

  return (path: string) => {
    return Array.some(compiled, (glob) => {
      return Glob.match(glob, path);
    });
  };
};
