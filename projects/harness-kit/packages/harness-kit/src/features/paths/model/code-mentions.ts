import { Array, Function, Match, Option, pipe, RegExp, Result, String } from 'effect';

import { braceAlternatives, WILDCARD } from '#src/shared/model/glob-match.ts';
import { checkedRegExp, type RegExpText, RegExpTextSchema } from '#src/shared/model/regexp-text.ts';

/**
 * A reading of a protected glob in the code an interpreter runs: the glob, the pattern that finds a name of a path it
 * matches in code, and whether the pattern reads the glob (`exact`), or is the fallback of a glob too large to read, which
 * every code matches.
 */
export interface CodeMention {
  readonly exact: boolean;
  readonly glob: string;
  readonly pattern: RegExpText;
}

/**
 * The text of a protected path that code names, as the code writes it, with the glob it matches.
 */
export interface CodeMatch {
  readonly exact: boolean;
  readonly glob: string;
  readonly mention: string;
}

/**
 * A character of a file name as code writes it, which a wildcard of a glob stands for: any but a quote (which ends the
 * string that holds the name), a newline and a slash (a wildcard never crosses a folder).
 */
const NAME_CHARACTER = `[^'"\\n/]`;

/**
 * The most characters a `*` stands for. Every wildcard of a pattern is bounded, and none but a folder wildcard may
 * contain a slash, so that no pattern backtracks more than polynomially on long code.
 */
const MOST_NAME = 255;

/**
 * The most folders a `**` between two names stands for.
 */
const MOST_FOLDERS = 64;

/**
 * What may not come before a name in code for it to be a file or folder name that starts there: a name character, a
 * closing bracket or parenthesis or a `?`, since `process.env`, `os.environ`, `import.meta.env` and `obj?.env` hold
 * `.env` as a member of a name, not as a file.
 */
const NOT_AFTER_NAME = '(?<![\\w$)\\]?])';

/**
 * What may not follow a name in code for it to be the whole file name: more name characters (`.envrc` is no `.env`) or a
 * member (`.pem.length`).
 */
const NOT_BEFORE_MORE = '(?![\\w-]|\\.\\w)';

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

  return Array.filter(trimmed, (piece, index) => {
    return !(
      isLoose(piece) &&
      Option.exists(Array.get(trimmed, index - 1), ({ kind }) => {
        return kind === piece.kind;
      })
    );
  });
};

/**
 * The pattern a glob piece stands for in code: a wildcard for the characters of a name (bounded), `**` for the folders
 * before it (each ends in its slash, so there is one way to split them), a literal for itself, which needs no name
 * character before it when it starts a name.
 */
const piecePattern = ({ kind, startsName, text }: Piece) => {
  return Match.value(kind).pipe(
    Match.when('folders', () => {
      return `(?:${NAME_CHARACTER}{0,${MOST_NAME}}/){0,${MOST_FOLDERS}}`;
    }),
    Match.when('one', Function.constant(NAME_CHARACTER)),
    Match.when('run', () => {
      return `${NAME_CHARACTER}{0,${MOST_NAME}}`;
    }),
    Match.when('literal', () => {
      if (startsName) {
        return String.concat(NOT_AFTER_NAME, RegExp.escape(text));
      }

      return RegExp.escape(text);
    }),
    Match.exhaustive,
  );
};

/**
 * The pattern, as text, that finds the paths a glob without brace alternatives matches in code, as one token the code
 * writes (`open('keys/id_rsa')` for `keys/id_[rd]sa`): its wildcards stand for the characters of a name, a literal at
 * the start of a name needs no name character before it (so `.env*` finds `.env.local` and not `process.env`), and a
 * literal that ends the glob needs no more name or member after it (so `*.pem` finds `server.pem`, not `x.pem.length`).
 * A wildcard at either end of the glob is left out, since the code is searched whole.
 */
const globPattern = (glob: string) => {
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

  const body = Array.join([...Array.map(innerPieces(pieces), piecePattern), endsName ? NOT_BEFORE_MORE : ''], '');

  return RegExpTextSchema.make(String.isNonEmpty(body) ? body : '(?:)');
};

/**
 * The pattern, as text, that finds a plain path, or its file name, as a name in code.
 */
const namePattern = (name: string) => {
  return RegExpTextSchema.make(Array.join([NOT_AFTER_NAME, RegExp.escape(name), NOT_BEFORE_MORE], ''));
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
        pattern: globPattern(alternative),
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
      pattern: namePattern(name),
    });
  });
};

/**
 * The reading of a glob of more alternatives than a guard reads: any code at all, since it cannot tell which paths the
 * glob protects.
 */
const unreadable = (glob: string): CodeMention => {
  return {
    exact: false,
    glob,
    pattern: RegExpTextSchema.make('\\S'),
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
 * The first reading that finds a protected path in code, with the text of the code that matched.
 */
export const codeMatch = (mentions: readonly CodeMention[], code: string): Option.Option<CodeMatch> => {
  return Array.findFirst(mentions, ({ exact, glob, pattern }) => {
    return pipe(
      code,
      String.match(checkedRegExp(pattern)),
      Option.map(([mention]): CodeMatch => {
        return {
          exact,
          glob,
          mention: mention ?? '',
        };
      }),
    );
  });
};
