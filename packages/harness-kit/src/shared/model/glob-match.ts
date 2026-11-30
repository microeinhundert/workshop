import { Array, Glob } from 'effect';

/**
 * Whether a slash-separated path, such as a file relative to a folder or a branch name, matches a glob, as Effect's
 * `Glob` reads it with `dot`: `*` and `?` match within one segment, `[…]` one character of a set, `{a,b}` either
 * alternative and a `**` segment any number of segments; names starting with `.` match like any other.
 */
export const matchesGlob = (glob: string) => {
  const compiled = Glob.make(glob, {
    dot: true,
  });

  return (path: string) => {
    return Glob.match(compiled, path);
  };
};

/**
 * Whether a path matches at least one of the given globs.
 */
export const matchesAnyGlob = (globs: readonly string[]) => {
  const matchers = Array.map(globs, matchesGlob);

  return (path: string) => {
    return Array.some(matchers, (matches) => {
      return matches(path);
    });
  };
};
