import { type DoubleQuotedPart, type WalkedWord, type Word, type WordPart, wordValue } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Match, Option, pipe, Record, Result, String } from 'effect';

import { type Binding, bindingsOf, holdsAt } from '#src/features/protection/model/line-bindings.ts';
import type { Variables } from '#src/features/protection/model/line-variables.ts';

/**
 * Something in a Bash command the guards cannot resolve, so they cannot tell what it writes or runs: its text as the
 * command holds it, and why.
 */
export interface Unresolved {
  readonly text: string;
  readonly why: string;
}

/**
 * The value a variable holds at an offset of its script, when the line gives it literally.
 */
export type ScopedLookup = (name: string, offset: number) => Option.Option<string>;

/**
 * A value that expands to the one word it reads as, unquoted too: no blank to split it, no pattern to expand, no quote,
 * expansion or operator of the shell.
 */
const PLAIN_VALUE = /^[\w./:@%+,=~-]*$/u;

/**
 * A path that names several the shell expands it to: a wildcard (`*`, `?`, a closed `[…]`) or a brace expansion
 * (`{a,b}`, `{1..3}`). A lone `[`, such as the program `[`, matches itself.
 */
const PATTERN = /[*?]|\[[^\]]*\]|\{[^{}]*(?:,|\.\.)[^{}]*\}/u;

/**
 * A plain reference to a variable in text: `$name` or `${name}`.
 */
const PLAIN_REFERENCE = /\$(?:\{([A-Za-z_]\w*)\}|([A-Za-z_]\w*))/gu;

/**
 * What remains of an expansion in text once its plain references are resolved: a `$` or a backtick.
 */
const EXPANSION = /[$`]/u;

/**
 * A leading `~` the shell expands to the home folder: alone or before a `/`.
 */
const HOME_TILDE = /^~(?=\/|$)/u;

/**
 * Whether a path names several the shell expands it to (`dist/*.js`, `.claude/{a,b}.json`).
 */
export const isPattern = (path: string) => {
  return PATTERN.test(path);
};

/**
 * The binding that gives a variable its one value at an offset: the only binding of it in the script, a plain
 * assignment that holds there (`holdsAt`).
 */
const onlyAssignment = (found: readonly Binding[], offset: number) => {
  return pipe(
    Option.liftPredicate(found, Array.isReadonlyArrayNonEmpty),
    Option.filter((all) => {
      return all.length === 1;
    }),
    Option.map(Array.headNonEmpty),
    Option.filter((binding) => {
      return binding.kind === 'value' && holdsAt(binding, offset);
    }),
  );
};

/**
 * The values a script's variables hold where they are read, when the line gives them literally: a variable of the
 * hook's environment (`trusted`) the script does not bind, or one the script binds exactly once, with a plain
 * assignment that runs unconditionally before the offset (`holdsAt`) to a plain value (`PLAIN_VALUE`), which may read
 * such variables in turn. Every other variable has no known value: one set by `read`, a loop or an earlier call, one
 * bound twice, conditionally or in a subshell, one whose value would split into words or expand as a pattern.
 */
export const knownValues = (bindings: readonly Binding[], trusted: Variables): ScopedLookup => {
  /**
   * The value of a variable at an offset, reading the variables its assignment reads where it runs.
   */
  const lookup: ScopedLookup = (name, offset) => {
    const found = bindingsOf(bindings, name);

    if (Array.isReadonlyArrayEmpty(found)) {
      return Record.get(trusted, name);
    }

    return pipe(
      onlyAssignment(found, offset),
      Option.flatMap((binding) => {
        return Option.flatMap(Array.head(binding.words), (word) => {
          return wordValue(word, (inner) => {
            return lookup(inner, binding.span.start);
          });
        });
      }),
      Option.filter((value) => {
        return PLAIN_VALUE.test(value);
      }),
    );
  };

  return lookup;
};

/**
 * Why a parameter expansion cannot be resolved at an offset: an operator after its name, or a variable with no known
 * value; none for `$name` or `${name}` of a known variable.
 */
const parameterProblem = ({ name, text }: { readonly name: string; readonly text: string }, lookup: ScopedLookup, offset: number) => {
  if (text !== `$${name}` && text !== `\${${name}}`) {
    return Option.some(`\`${text}\` applies an operator to a variable`);
  }

  if (Option.isSome(lookup(name, offset))) {
    return Option.none();
  }

  return Option.some(`\`${text}\` holds no value harness-kit can read off the line; write the path out`);
};

/**
 * Why a word part cannot be resolved, or none for a part whose text the line gives: a substitution, arithmetic, an
 * operator on a parameter, or a variable with no known value.
 */
const partProblem = (part: DoubleQuotedPart | WordPart, lookup: ScopedLookup, offset: number): Option.Option<string> => {
  return Match.value(part).pipe(
    Match.tag('DoubleQuoted', ({ parts }) => {
      return Array.findFirst(parts, (inner) => {
        return partProblem(inner, lookup, offset);
      });
    }),
    Match.tag('CommandSubstitution', ({ text }) => {
      return Option.some(pipe(text, String.startsWith('${')) ? `\`${text}\` runs commands in the line's own shell` : `\`${text}\` is a command substitution`);
    }),
    Match.tag('ProcessSubstitution', ({ text }) => {
      return Option.some(`\`${text}\` is a process substitution`);
    }),
    Match.tag('Arithmetic', ({ text }) => {
      return Option.some(`\`${text}\` is arithmetic`);
    }),
    Match.tag('ArrayValue', ({ text }) => {
      return Option.some(`\`${text}\` is an array`);
    }),
    Match.tag('Parameter', (parameter) => {
      return parameterProblem(parameter, lookup, offset);
    }),
    Match.tag('AnsiCQuoted', 'Escaped', 'Literal', 'SingleQuoted', Function.constant(Option.none())),
    Match.exhaustive,
  );
};

/**
 * A resolved text, or why not when it starts with a `~` the hook does not expand (`~user`, `~+`).
 */
const requireTildeFree = (text: string): Result.Result<string, string> => {
  if (pipe(text, String.startsWith('~'))) {
    return Result.fail(`\`${text}\` starts with a \`~\` form harness-kit does not expand`);
  }

  return Result.succeed(text);
};

/**
 * The text a word expands to when every part of it is text as written or a variable whose value the line gives
 * (`knownValues`), a leading `~` expanded; else why not. The one definition of a resolved write target: a command or
 * process substitution, arithmetic, a parameter operator (`${d:0}`, `${d/a/b}`, `${!d}`, `${d@P}`) or a variable with
 * no known value leaves it unresolved.
 */
export const requireWordValue = (word: Word, lookup: ScopedLookup): Result.Result<string, string> => {
  const offset = word.span.start;

  const problem = Array.findFirst(word.parts, (part) => {
    return partProblem(part, lookup, offset);
  });

  if (Option.isSome(problem)) {
    return Result.fail(problem.value);
  }

  const value = wordValue(word, (name) => {
    return lookup(name, offset);
  });

  return Result.flatMap(Result.fromOption(value, Function.constant('it starts with a `~` and the home folder is not known')), requireTildeFree);
};

/**
 * The plain references (`$name`, `${name}`) of a text, each with the value its variable holds at an offset.
 */
const plainReferences = (text: string, lookup: ScopedLookup, offset: number) => {
  return pipe(
    text,
    String.matchAll(PLAIN_REFERENCE),
    Array.fromIterable,
    Array.map((match) => {
      return {
        text: match[0],
        value: lookup(match[1] ?? match[2] ?? '', offset),
      };
    }),
  );
};

/**
 * The texts of the given words that read like an expansion (`$NAME$`, `$(x)`) but that no word of them expands: each is
 * written in single quotes (or escaped) in every word that holds it, so the shell passes it on as it is. A text that
 * one word quotes and another expands stays an expansion.
 */
export const literalTexts = (words: readonly WalkedWord[]) => {
  const expanded = Array.filterMap(words, ({ expands, text }) => {
    if (!expands) {
      return Result.failVoid;
    }

    return Result.succeed(text);
  });

  return Array.filterMap(words, ({ expands, text }) => {
    if (expands || !EXPANSION.test(text) || Array.contains(expanded, text)) {
      return Result.failVoid;
    }

    return Result.succeed(text);
  });
};

/**
 * The text an argument expands to, as the walk gives it (quotes removed, expansions as written), when its only
 * expansions are plain references to variables whose value the line gives at `offset` and a leading `~`; else why
 * not. Text the shell would leave alone (`'$d'`) reads as an expansion here: the caller passes the texts of the words
 * that do not expand (`literalTexts`) on as they are.
 */
export const requireTextValue = (text: string, lookup: ScopedLookup, offset: number): Result.Result<string, string> => {
  const references = plainReferences(text, lookup, offset);

  const unknown = Array.findFirst(references, (reference) => {
    return Option.isNone(reference.value);
  });

  if (Option.isSome(unknown)) {
    return Result.fail(`\`${unknown.value.text}\` holds no value harness-kit can read off the line; write the path out`);
  }

  const replaced = Array.reduce(references, text, (current, reference) => {
    return pipe(current, String.replace(reference.text, Option.getOrElse(reference.value, Function.constant(reference.text))));
  });

  if (EXPANSION.test(replaced)) {
    return Result.fail(`\`${text}\` holds an expansion`);
  }

  const home = lookup('HOME', offset);

  return requireTildeFree(Option.isSome(home) ? pipe(replaced, String.replace(HOME_TILDE, home.value)) : replaced);
};

/**
 * The climbs still to make and the segment a plain path segment keeps: a pending climb cancels it.
 */
const climbsBefore = (climbs: number, segment: string): readonly [number, readonly string[]] => {
  if (climbs > 0) {
    return [climbs - 1, []];
  }

  return [climbs, [segment]];
};

/**
 * The climbs still to make and the segment a path segment keeps, read from the right: `..` adds a climb, `.` and an
 * empty segment keep nothing, and any other segment is cancelled by a pending climb or kept.
 */
const readSegment = (climbs: number, segment: string): readonly [number, readonly string[]] => {
  return Match.value(segment).pipe(
    Match.withReturnType<readonly [number, readonly string[]]>(),
    Match.when('..', () => {
      return [climbs + 1, []];
    }),
    Match.whenOr('', '.', () => {
      return [climbs, []];
    }),
    Match.orElse(() => {
      return climbsBefore(climbs, segment);
    }),
  );
};

/**
 * The segments of a path with `.` and `..` resolved; a `..` at the root climbs nowhere.
 */
const resolvedSegments = (segments: readonly string[]): readonly string[] => {
  const [, kept] = Array.mapAccum(Array.reverse(segments), 0, readSegment);

  return Array.reverse(Array.flatten(kept));
};

/**
 * A path joined onto a folder and normalised, as the shell resolves a relative path: `.` and `..` resolved, slashes
 * collapsed.
 */
export const resolvePath = (folder: string, file: string) => {
  const joined = pipe(file, String.startsWith('/')) ? file : `${folder}/${file}`;

  const kept = resolvedSegments(String.split(joined, '/'));

  return `/${Array.join(kept, '/')}`;
};

/**
 * An unresolved construct when the given check found one, none otherwise.
 */
export const unresolvedWhen = (found: boolean, unresolved: Unresolved): Option.Option<Unresolved> => {
  if (!found) {
    return Option.none();
  }

  return Option.some(unresolved);
};
