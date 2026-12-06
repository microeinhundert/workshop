import { Array, Effect, Function, Match, Option, pipe, type Predicate, Result, String } from 'effect';

import { FOLDERS, literalElements, RUN, testElement } from '#src/features/paths/model/code-elements.ts';
import { findMatch } from '#src/features/paths/model/code-matcher.ts';
import { compileProgram, type Element, isNameCharacter, type Program } from '#src/features/paths/model/code-program.ts';
import type { Span } from '#src/features/paths/model/code-scan.ts';
import { braceAlternatives, WILDCARD } from '#src/shared/model/glob-match.ts';

/**
 * A reading of a protected glob in the code an interpreter runs: the glob and the program that finds a name of a path it
 * matches in code.
 */
export interface CodeMention {
  /**
   * Whether the program reads the glob, rather than being the fallback of a glob too large to read, which every code
   * matches.
   */
  readonly exact: boolean;
  readonly glob: string;
  readonly program: Program;
}

/**
 * Where code names a protected path (the span of the text in the code that was read, which a caller that read a folded
 * copy takes from the original), with the glob it matches.
 */
export interface CodeMatch {
  readonly exact: boolean;
  readonly glob: string;
  readonly span: Span;
}

/**
 * The parts of a glob: a leading-folder wildcard (`**` and the slash after it, which may match nothing), a run of
 * stars, a `?`, a character class, a brace group that is left (`{1..3}`), a literal and a lone `[` or `{`.
 */
const GLOB_TOKEN = /\*\*\/|\*+|\?|\[[^\]]*\]|\{[^}]*\}|[^*?[{]+|[[{]/gu;

/**
 * What a part of a glob stands for in code: `folders` (a `**` and its slash: any number of folders), `run` (any characters of a name),
 * `one` (a `?` or a class: one character) or `literal` (itself).
 */
type PieceKind = 'folders' | 'literal' | 'one' | 'run';

/**
 * A part of a glob, with whether it is the first of a name (the start of the glob, or right after `**` and its slash).
 */
interface Piece {
  readonly kind: PieceKind;
  readonly startsName: boolean;
  readonly text: string;
}

/**
 * What a glob token stands for. A lone `[` or `{` is no wildcard but a literal.
 */
const pieceKind = (token: string): PieceKind => {
  return Match.value(token).pipe(
    Match.when('**/', Function.constant<PieceKind>('folders')),
    Match.when('?', Function.constant<PieceKind>('one')),
    Match.when((text) => {
      return pipe(text, String.startsWith('[')) && pipe(text, String.endsWith(']'));
    }, Function.constant<PieceKind>('one')),
    Match.when((text) => {
      return WILDCARD.test(text) && !Array.contains(['[', '{'], text);
    }, Function.constant<PieceKind>('run')),
    Match.orElse(Function.constant<PieceKind>('literal')),
  );
};

/**
 * The tokens of a glob without brace alternatives.
 */
const globTokens = (glob: string) => {
  return pipe(
    glob,
    String.matchAll(GLOB_TOKEN),
    Array.fromIterable,
    Array.map(([token]) => {
      return token ?? '';
    }),
  );
};

/**
 * Whether a piece is a wildcard that may match nothing, which the ends of a pattern need not hold: code is searched, not
 * anchored, so the text a leading or trailing one stands for is no part of what decides whether a path is named.
 */
const isLoose = ({ kind }: Piece) => {
  return kind === 'folders' || kind === 'run';
};

/**
 * The pieces of a glob without its leading and trailing wildcards that may match nothing, and with adjacent ones of a
 * kind merged into one (`**` after `*` stands for what `*` stands for).
 */
const innerPieces = (pieces: readonly Piece[]) => {
  const trimmed = pipe(pieces, Array.dropWhile(isLoose), Array.reverse, Array.dropWhile(isLoose), Array.reverse);

  return Array.dedupeAdjacentWith(trimmed, (left, right) => {
    return isLoose(left) && left.kind === right.kind;
  });
};

/**
 * What a glob piece stands for in code: a wildcard for the characters of a name, `**` for the folders before it (each
 * ends in its slash, so there is one way to split them), a literal for its characters, which need no name character
 * before the first when it starts a name.
 */
const pieceElements = ({ kind, startsName, text }: Piece): readonly Element[] => {
  return Match.value(kind).pipe(
    Match.when('folders', Function.constant<readonly Element[]>([FOLDERS])),
    Match.when('one', Function.constant<readonly Element[]>([testElement(isNameCharacter)])),
    Match.when('run', Function.constant<readonly Element[]>([RUN])),
    Match.when('literal', () => {
      return literalElements(text, startsName);
    }),
    Match.exhaustive,
  );
};

/**
 * The program that finds the paths a glob without brace alternatives matches in code, as one token the code writes
 * (`open('keys/id_rsa')` for `keys/id_[rd]sa`): its wildcards stand for the characters of a name, a literal at the start
 * of a name needs no name character before it (so `.env*` finds `.env.local` and not `process.env`), and a literal that
 * ends the glob needs no more name or member after it (so `*.pem` finds `server.pem`, not `x.pem.length`). A wildcard
 * at either end of the glob is left out, since the code is searched whole. The program reads the code once, however many
 * wildcards the glob has.
 */
const globProgram = (glob: string) => {
  const tokens = globTokens(glob);

  const pieces = Array.map(tokens, (token, index): Piece => {
    return {
      kind: pieceKind(token),
      startsName: index === 0 || tokens[index - 1] === '**/',
      text: token,
    };
  });

  const endsName = Option.exists(Array.last(pieces), ({ kind, text }) => {
    return kind === 'literal' && !pipe(text, String.endsWith('/'));
  });

  return compileProgram(Array.flatMap(innerPieces(pieces), pieceElements), endsName);
};

/**
 * The program that finds a plain path, or its file name, as a name in code.
 */
const nameProgram = (name: string) => {
  return compileProgram(literalElements(name, true), true);
};

/**
 * The readings of one brace alternative of a glob: for a path without a wildcard, the path itself and its file name,
 * else the glob read as the path it matches.
 */
const alternativeMentions = (glob: string, alternative: string): readonly CodeMention[] => {
  if (WILDCARD.test(alternative)) {
    return [
      {
        exact: true,
        glob,
        program: globProgram(alternative),
      },
    ];
  }

  const names = [alternative, Array.lastNonEmpty(String.split(alternative, '/'))];

  return Array.filterMap(Array.dedupe(names), (name) => {
    if (!String.isNonEmpty(name)) {
      return Result.failVoid;
    }

    return Result.succeed<CodeMention>({
      exact: true,
      glob,
      program: nameProgram(name),
    });
  });
};

/**
 * A character that is no white space.
 */
const isVisible: Predicate.Predicate<string> = (character) => {
  return !/\s/u.test(character);
};

/**
 * The reading of a glob of more alternatives than a guard reads: any code at all, since it cannot tell which paths the
 * glob protects.
 */
const unreadable = (glob: string): CodeMention => {
  return {
    exact: false,
    glob,
    program: compileProgram([testElement(isVisible)], false),
  };
};

/**
 * How a protected glob is found in the code an interpreter runs (`codeMatch`): for each glob, its brace alternatives
 * apart, a path without a wildcard by itself and by its file name, a path with one as the glob read into code (a
 * wildcard stands for the characters of a name, `secrets/**` for `secrets/` and what follows). A glob of more
 * alternatives than a guard reads matches any code.
 */
export const codeMentions = (globs: readonly string[]): readonly CodeMention[] => {
  return Array.flatMap(globs, (glob) => {
    return Option.match(braceAlternatives(glob), {
      onNone: Function.constant([unreadable(glob)]),
      onSome: (alternatives) => {
        return Array.flatMap(alternatives, (alternative) => {
          return alternativeMentions(glob, alternative);
        });
      },
    });
  });
};

/**
 * The first reading that finds a protected path in code, with the span of the code that matched, read in steps that give a
 * timeout its turn (`findMatch`).
 */
export const codeMatch = (mentions: readonly CodeMention[], code: string): Effect.Effect<Option.Option<CodeMatch>> => {
  return Array.match(mentions, {
    onEmpty: Function.constant(Effect.succeedNone),
    onNonEmpty: ([{ exact, glob, program }, ...rest]) => {
      return Effect.flatMap(
        findMatch(program, code),
        Option.match({
          onNone: () => {
            return codeMatch(rest, code);
          },
          onSome: (span) => {
            return Effect.succeedSome<CodeMatch>({
              exact,
              glob,
              span,
            });
          },
        }),
      );
    },
  });
};
