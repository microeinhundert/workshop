import { Array, Data, Function, Glob, Match, MutableHashMap, Option, pipe, Predicate, Schema, String } from 'effect';

import { unexpressedCheck } from '#src/shared/model/json-schema-check.ts';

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
  Schema.makeFilter(
    (glob) => {
      if (pipe(glob, String.startsWith('/'))) {
        return `is not a glob relative to the folder it is matched in (no leading /, no . or .. segment): ${glob}`;
      }

      const dotSegment = Array.some(String.split(glob, '/'), (segment) => {
        return Array.contains(DOT_SEGMENTS, segment);
      });

      return !dotSegment || `is not a glob relative to the folder it is matched in (no leading /, no . or .. segment): ${glob}`;
    },
    {
      toJsonSchema: unexpressedCheck,
    },
  ),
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
export const WILDCARD = /[*?[{]/u;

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
 * Whether the rests of two paths from the given indexes may name the same path, each pair of indexes answered once
 * (`answers`), so that paths of many `**` take time in proportion to their lengths multiplied, not to the ways `**`
 * may split them.
 */
const restsMeet = (left: readonly PathSegment[], right: readonly PathSegment[], answers: MutableHashMap.MutableHashMap<number, boolean>) => {
  /**
   * Whether the rests from `leftIndex` and `rightIndex` meet.
   */
  const meet = (leftIndex: number, rightIndex: number): boolean => {
    const key = leftIndex * (right.length + 1) + rightIndex;

    return Option.getOrElse(MutableHashMap.get(answers, key), () => {
      const answer = Option.match(Option.all([Array.get(left, leftIndex), Array.get(right, rightIndex)]), {
        onNone: () => {
          return Array.every([...Array.drop(left, leftIndex), ...Array.drop(right, rightIndex)], isAnyDepth);
        },
        onSome: ([leftHead, rightHead]) => {
          if (isAnyDepth(leftHead)) {
            return meet(leftIndex + 1, rightIndex) || meet(leftIndex, rightIndex + 1);
          }

          if (isAnyDepth(rightHead)) {
            return meet(leftIndex, rightIndex + 1) || meet(leftIndex + 1, rightIndex);
          }

          return segmentPairMeets(leftHead, rightHead) && meet(leftIndex + 1, rightIndex + 1);
        },
      });

      MutableHashMap.set(answers, key, answer);

      return answer;
    });
  };

  return meet(0, 0);
};

/**
 * Whether two paths, either of which may hold wildcards and `**`, may name the same path: the question a guard asks of
 * a write whose target is a pattern (`rm dist/*`) and the paths it protects, which may be patterns too. A `**` takes
 * none or more of the other's segments; once one path runs out, the other meets it only with nothing left but `**`.
 */
export const segmentsMeet = (left: readonly PathSegment[], right: readonly PathSegment[]): boolean => {
  return restsMeet(left, right, MutableHashMap.empty());
};

/**
 * How many alternatives a brace expansion may give before a guard stops reading it.
 */
const MOST_ALTERNATIVES = 256;

/**
 * Where a scan for the first brace group with alternatives stands: how deep it is in braces, where the open group
 * starts, the commas at its top level, and the group once found.
 */
interface BraceScan {
  readonly commas: readonly number[];
  readonly depth: number;
  readonly found: Option.Option<BraceGroup>;
  readonly open: number;
}

/**
 * A brace group with alternatives: where it opens and closes, and the commas at its top level.
 */
interface BraceGroup {
  readonly close: number;
  readonly commas: readonly number[];
  readonly open: number;
}

/**
 * The scan after a `{` at `index`: one level deeper, a new group when it opens at the top level.
 */
const openGroup = (scan: BraceScan, index: number): BraceScan => {
  if (scan.depth > 0) {
    return {
      ...scan,
      depth: scan.depth + 1,
    };
  }

  return {
    ...scan,
    commas: [],
    depth: 1,
    open: index,
  };
};

/**
 * The scan after a `,` at `index`: a comma of the open group when it stands at its top level.
 */
const groupComma = (scan: BraceScan, index: number): BraceScan => {
  if (scan.depth !== 1) {
    return scan;
  }

  return {
    ...scan,
    commas: [...scan.commas, index],
  };
};

/**
 * The scan after a `}` at `index`: the group found when it closes the outermost group and that group has commas.
 */
const closeGroup = (scan: BraceScan, index: number): BraceScan => {
  if (scan.depth === 0) {
    return scan;
  }

  const depth = scan.depth - 1;

  if (depth > 0 || !Array.isReadonlyArrayNonEmpty(scan.commas)) {
    return {
      ...scan,
      depth,
    };
  }

  return {
    ...scan,
    depth,
    found: Option.some({
      close: index,
      commas: scan.commas,
      open: scan.open,
    }),
  };
};

/**
 * The scan after one more character at `index`; a scan that found its group stays as it is.
 */
const scanCharacter = (scan: BraceScan, character: string, index: number): BraceScan => {
  if (Option.isSome(scan.found)) {
    return scan;
  }

  return Match.value(character).pipe(
    Match.when('{', () => {
      return openGroup(scan, index);
    }),
    Match.when(',', () => {
      return groupComma(scan, index);
    }),
    Match.when('}', () => {
      return closeGroup(scan, index);
    }),
    Match.orElse(Function.constant(scan)),
  );
};

/**
 * A scan that has read nothing yet.
 */
const NO_SCAN: BraceScan = {
  commas: [],
  depth: 0,
  found: Option.none(),
  open: -1,
};

/**
 * The first brace group of a text that has alternatives (`{a,b}`), not a sequence (`{1..3}`) or a lone `{}`.
 */
const firstBraceGroup = (text: string) => {
  return Array.reduce(Array.fromIterable(text), NO_SCAN, scanCharacter).found;
};

/**
 * The texts a brace expansion makes of a text, as bash makes them, nested groups included and a group that spans a
 * slash too (`{.claude/settings.json,x}`); none when there would be more than a guard reads, which then treats the text
 * as unresolved. A sequence (`{1..3}`) stays as written: a pattern reads it as a wildcard.
 */
export const braceAlternatives = (text: string): Option.Option<readonly string[]> => {
  return Option.match(firstBraceGroup(text), {
    onNone: () => {
      return Option.some([text]);
    },
    onSome: ({ close, commas, open }) => {
      const bounds = [open, ...commas, close];

      const alternatives = Array.map(Array.drop(bounds, 1), (end, index) => {
        return pipe(text, String.slice(0, open), String.concat(pipe(text, String.slice((bounds[index] ?? open) + 1, end))), String.concat(pipe(text, String.slice(close + 1))));
      });

      return pipe(
        Option.all(Array.map(alternatives, braceAlternatives)),
        Option.map(Array.flatten),
        Option.filter((expanded) => {
          return expanded.length <= MOST_ALTERNATIVES;
        }),
      );
    },
  });
};
