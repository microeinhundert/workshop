import { Array, Data, Function, Glob, Match, pipe, Predicate, Schema, String } from 'effect';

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

/**
 * One segment of a path that may hold wildcards: a name as written (`Name`), a glob over one name (`Wildcard`), or a
 * `**` that spans any number of segments, none included (`AnyDepth`).
 */
export type PathSegment = Data.TaggedEnum<{
  readonly AnyDepth: {
    readonly [Key in never]: never;
  };
  readonly Name: {
    readonly text: string;
  };
  readonly Wildcard: {
    readonly glob: Glob.Glob;
  };
}>;

/**
 * Builds and matches path segments.
 */
export const PathSegment = Data.taggedEnum<PathSegment>();

/**
 * Whether a segment spans any number of segments.
 */
const isAnyDepth = PathSegment.$is('AnyDepth');

/**
 * A character that makes a segment match more than its own text: `*`, `?`, a `[…]` class or `{a,b}` alternatives.
 */
const WILDCARD = /[*?[{]/u;

/**
 * A shell brace sequence, `{1..3}`, which names any of its steps: Effect's `Glob` has no such form, so it reads as `*`.
 */
const BRACE_SEQUENCE = /\{[^{}]*\.\.[^{}]*\}/gu;

/**
 * The segments of a slash-separated path, empty ones (a leading or doubled slash) left out.
 */
const splitSegments = (path: string) => {
  return Array.filter(String.split(path, '/'), String.isNonEmpty);
};

/**
 * The segments of a path whose every segment is a name as written, whatever characters it holds.
 */
export const nameSegments = (path: string): readonly PathSegment[] => {
  return Array.map(splitSegments(path), (text) => {
    return PathSegment.Name({
      text,
    });
  });
};

/**
 * One segment of a path pattern: `**` spans any depth, a segment with a wildcard is a glob over one name, any other is
 * a name.
 */
const patternSegment = (segment: string): PathSegment => {
  return Match.value(segment).pipe(
    Match.when('**', () => {
      return PathSegment.AnyDepth();
    }),
    Match.when(
      (text) => {
        return WILDCARD.test(text);
      },
      (text) => {
        return PathSegment.Wildcard({
          glob: compileGlob(pipe(text, String.replaceAll(BRACE_SEQUENCE, '*'))),
        });
      },
    ),
    Match.orElse((text) => {
      return PathSegment.Name({
        text,
      });
    }),
  );
};

/**
 * The segments of a path pattern, a glob of the kit's syntax or a shell path that may expand to several (`dist/*.js`,
 * `file{1..3}.txt`).
 */
export const patternSegments = (pattern: string): readonly PathSegment[] => {
  return Array.map(splitSegments(pattern), patternSegment);
};

/**
 * Whether a segment may name an entry of the given name: a name when equal, a glob when it matches, `**` always.
 */
const namesEntry = (segment: PathSegment, name: string) => {
  return PathSegment.$match(segment, {
    AnyDepth: Function.constTrue,
    Name: ({ text }) => {
      return text === name;
    },
    Wildcard: ({ glob }) => {
      return Glob.match(glob, name);
    },
  });
};

/**
 * Whether two segments may name the same entry: two names when equal, a glob when it matches the other's name, two
 * globs always.
 */
const segmentPairMeets = (left: PathSegment, right: PathSegment) => {
  if (Predicate.isTagged(right, 'Name')) {
    return namesEntry(left, right.text);
  }

  if (Predicate.isTagged(left, 'Name')) {
    return namesEntry(right, left.text);
  }

  return true;
};

/**
 * Whether two paths, either of which may hold wildcards and `**`, may name the same path: the question a guard asks of
 * a write whose target is a pattern (`rm dist/*`) and the paths it protects, which may be patterns too. A `**` takes
 * none or more of the other's segments; once one path runs out, the other meets it only with nothing left but `**`.
 */
export const segmentsMeet = (left: readonly PathSegment[], right: readonly PathSegment[]): boolean => {
  if (!Array.isReadonlyArrayNonEmpty(left) || !Array.isReadonlyArrayNonEmpty(right)) {
    return Array.every([...left, ...right], isAnyDepth);
  }

  const [leftHead, ...leftRest] = left;
  const [rightHead, ...rightRest] = right;

  if (isAnyDepth(leftHead)) {
    return segmentsMeet(leftRest, right) || segmentsMeet(left, rightRest);
  }

  if (isAnyDepth(rightHead)) {
    return segmentsMeet(left, rightRest) || segmentsMeet(leftRest, right);
  }

  return segmentPairMeets(leftHead, rightHead) && segmentsMeet(leftRest, rightRest);
};
