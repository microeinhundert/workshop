import { Array, Glob, pipe, Schema, String } from 'effect';

/**
 * A glob compiled as the kit matches paths: Effect's `Glob` with `dot`, so that wildcards and `**` also see names that
 * start with `.` (`.github`, `.claude`).
 */
const compileGlob = (glob: string) => {
  return Glob.make(glob, {
    dot: true,
  });
};

/**
 * Whether a slash-separated path, such as a file relative to a folder or a branch name, matches a glob (Effect's
 * `Glob` syntax: `*` and `?` within one segment, a `**` segment across any number of segments, none included, `[…]`
 * classes, nested `{a,b}` alternatives and `\` escapes). The glob is compiled once.
 */
export const matchesGlob = (glob: string) => {
  const compiled = compileGlob(glob);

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

/**
 * The segments that name no entry of their own: a glob is matched against normalised relative paths, which hold none,
 * and `Glob` makes a pattern with one after `**` match nothing at all.
 */
const DOT_SEGMENTS = ['.', '..'];

/**
 * A glob as a configuration writes it, relative to the folder it is matched in: refused when decoding if it starts at
 * `/` or holds a `.` or `..` segment, since it would then match no path the kit gives it. Effect's `Glob` compiles
 * every other text; malformed syntax it reads literally, such as an unclosed `[` or a stray brace, matches itself.
 */
export const GlobSchema = Schema.NonEmptyString.check(
  Schema.makeFilter((glob) => {
    if (pipe(glob, String.startsWith('/'))) {
      return `is not a glob relative to the folder it is matched in (no leading /, no . or .. segment): ${glob}`;
    }

    const dotSegment = Array.some(String.split(glob, '/'), (segment) => {
      return Array.contains(DOT_SEGMENTS, segment);
    });

    return !dotSegment || `is not a glob relative to the folder it is matched in (no leading /, no . or .. segment): ${glob}`;
  }),
);
