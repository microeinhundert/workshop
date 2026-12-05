import { Array, Function, Match, Option, pipe, Predicate, RegExp, Result, String } from 'effect';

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
 * A character of a path as code writes it, which a wildcard of a glob stands for.
 */
const PATH_CHARACTER = '[\\w.\\-/@+~%]';

/**
 * What may not come before a name in code for it to be a file or folder name that starts there: a name character or a
 * closing bracket or parenthesis, since `process.env`, `os.environ` and `import.meta.env` hold `.env` as a member of a
 * name, not as a file.
 */
const NOT_AFTER_NAME = '(?<![\\w$)\\]])';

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
 * Whether a token of a glob is a wildcard: a run of stars, a `?`, a class or a brace group, not a lone bracket.
 */
const isWildcard = (token: string) => {
  return WILDCARD.test(token) && !Array.contains(['[', '{'], token);
};

/**
 * Whether a token of a glob is a literal text: no wildcard.
 */
const isLiteral = Predicate.not(isWildcard);

/**
 * The pattern a glob token stands for in code: a wildcard for the characters of a path, a literal for itself.
 */
const tokenPattern = (token: string) => {
  return Match.value(token).pipe(
    Match.when('**/', () => {
      return `(?:${PATH_CHARACTER}*/)?`;
    }),
    Match.when((text) => {
      return pipe(text, String.startsWith('['));
    }, Function.constant(PATH_CHARACTER)),
    Match.when('?', Function.constant(PATH_CHARACTER)),
    Match.when(isWildcard, () => {
      return `${PATH_CHARACTER}*`;
    }),
    Match.orElse(RegExp.escape),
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
 * The pattern, as text, that finds the paths a glob without brace alternatives matches in code, as one token the code
 * writes (`open('keys/id_rsa')` for `keys/id_[rd]sa`): its wildcards stand for the characters of a path, a literal at
 * the start of a name needs no name character before it (so `.env*` finds `.env.local` and not `process.env`), and a
 * literal that ends the glob needs no more name or member after it (so `*.pem` finds `server.pem`, not `x.pem.length`).
 */
const globPattern = (glob: string) => {
  const tokens = globTokens(glob);

  const parts = Array.map(tokens, (token, index) => {
    const startsName = index === 0 || tokens[index - 1] === '**/';

    return Array.join([startsName && isLiteral(token) ? NOT_AFTER_NAME : '', tokenPattern(token)], '');
  });

  const endsName = Option.exists(Array.last(tokens), (token) => {
    return isLiteral(token) && !pipe(token, String.endsWith('/'));
  });

  return RegExpTextSchema.make(Array.join([...parts, endsName ? NOT_BEFORE_MORE : ''], ''));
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
 * wildcard stands for the characters of a path, `secrets/**` for `secrets/` and what follows). A glob of more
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
