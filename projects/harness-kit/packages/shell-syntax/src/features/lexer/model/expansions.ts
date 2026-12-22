import { Array, Function, Option, pipe, String } from 'effect';

import { type ExpansionReader, lexArithmeticParts } from '#src/features/lexer/model/arithmetic-lexer.ts';
import { closingIndex, consumeBracketed } from '#src/features/lexer/model/bracket-closing.ts';
import { advance, consume, isAt, type Lexer, makeLexer, moveTo, position, reportFailure, rest, spanFrom } from '#src/features/lexer/model/lexer.ts';
import { Arithmetic, CommandSubstitution, Parameter, ProcessSubstitution, Word } from '#src/features/syntax/model/syntax-tree.ts';

/**
 * A parameter without braces: a name, a positional parameter or a special one (`$?`, `$@`, `$$`).
 */
const BARE_PARAMETER = /^\$([A-Za-z_]\w*|\d|[@*#?$!-])/u;

/**
 * The name a braced parameter (`${name:-default}`, `${#name}`) reads.
 */
const BRACED_NAME = /^\$\{#?([A-Za-z_]\w*|\d+|[@*#?$!-])/u;

/**
 * A backtick pair; a backslash escapes a backtick inside it.
 */
const BACKTICK_PAIR = /^`((?:[^`\\]|\\[\s\S])*)`/u;

/**
 * The escapes a backtick pair removes before its text is parsed: a backslash before a backtick, a dollar sign or a
 * backslash.
 */
const BACKTICK_ESCAPE = /\\([`$\\])/gu;

/**
 * How many of some offsets, in ascending order, lie before another, found by halving the range between `low` and `high`
 * it may be in: a pair holds as many escapes as characters, and each span asks twice.
 */
const countBefore = (offsets: readonly number[], offset: number, [low, high]: readonly [number, number] = [0, offsets.length]): number => {
  if (low >= high) {
    return low;
  }

  const middle = Math.floor((low + high) / 2);

  const isBefore = Option.exists(Array.get(offsets, middle), (candidate) => {
    return candidate < offset;
  });

  return countBefore(offsets, offset, isBefore ? [middle + 1, high] : [low, middle]);
};

/**
 * Where each offset of a backtick pair's text, with its escapes removed, sits in the caller's text: the caller's offset
 * of the text's first character, moved past every backslash removed before it, so that an escaped character's span
 * starts at its backslash.
 */
const backtickOffsets = (lexer: Lexer, start: number, inner: string) => {
  const removed = pipe(
    inner,
    String.matchAll(BACKTICK_ESCAPE),
    Array.fromIterable,
    Array.map((escape, index) => {
      return (escape.index ?? 0) - index;
    }),
  );

  return (offset: number) => {
    return lexer.callerOffset(start + 1 + offset + countBefore(removed, offset));
  };
};

/**
 * Where the parts of a braced parameter expansion start, right after its name, and its source text.
 */
interface BracedRange {
  readonly afterName: number;
  readonly text: string;
}

/**
 * An arithmetic expansion, `$((…))`, with the expansions and substitutions inside it, which `readExpansion` reads.
 */
const lexArithmetic = (lexer: Lexer, start: number, readExpansion: ExpansionReader) => {
  advance(lexer, 3);

  const text = consumeBracketed(lexer, start, {
    brackets: '()',
    depth: 2,
  });

  const resume = position(lexer);
  const end = pipe(text, String.endsWith('))')) ? resume - 2 : resume;

  moveTo(lexer, start + 3);

  const parts = lexArithmeticParts(
    lexer,
    {
      end,
      resume,
    },
    readExpansion,
  );

  return Arithmetic.make({
    parts,
    span: spanFrom(lexer, start),
    text,
  });
};

/**
 * A command substitution, `$(…)`, whose script the parser reads up to its closing parenthesis.
 */
const lexDollarSubstitution = (lexer: Lexer, start: number) => {
  advance(lexer, 2);

  const script = lexer.parseNested(lexer, 'parenthesis', start);

  return CommandSubstitution.make({
    backtick: false,
    script,
    span: spanFrom(lexer, start),
    text: pipe(lexer.source, String.slice(start, position(lexer))),
  });
};

/**
 * The parts of a braced parameter expansion after its name, read from `afterName` to the closing brace of its `text`,
 * which the lexer has consumed; `readExpansion` reads their expansions and substitutions.
 */
const bracedParts = (lexer: Lexer, { afterName, text }: BracedRange, readExpansion: ExpansionReader) => {
  const resume = position(lexer);

  moveTo(lexer, afterName);

  return lexArithmeticParts(
    lexer,
    {
      end: pipe(text, String.endsWith('}')) ? resume - 1 : resume,
      resume,
    },
    readExpansion,
  );
};

/**
 * The variable a braced parameter expansion reads, from the match of its name, or nothing when it names none.
 */
const bracedName = (named: Option.Option<RegExpMatchArray>) => {
  return pipe(
    named,
    Option.flatMapNullishOr((match) => {
      return match[1];
    }),
    Option.getOrElse(Function.constant('')),
  );
};

/**
 * Bash 5.3's command substitution in braces, `${ …; }` (a blank after the brace) or `${| …; }`, which runs its
 * commands in the current shell.
 */
const BRACE_SUBSTITUTION = /^\$\{(?:\||[ \t\n])/u;

/**
 * Bash 5.3's command substitution in braces, `${ …; }` or `${| …; }`, whose script the parser reads up to its closing
 * brace.
 */
const lexBraceSubstitution = (lexer: Lexer, start: number) => {
  advance(lexer, isAt(lexer, '${|') ? 3 : 2);

  const script = lexer.parseNested(lexer, 'brace', start);

  return CommandSubstitution.make({
    backtick: false,
    script,
    span: spanFrom(lexer, start),
    text: pipe(lexer.source, String.slice(start, position(lexer))),
  });
};

/**
 * A braced parameter expansion, `${…}`, with the expansions and substitutions after its name (in a default, a
 * subscript, an offset or a pattern), which `readExpansion` reads.
 */
const lexBracedParameter = (lexer: Lexer, start: number, readExpansion: ExpansionReader) => {
  const named = pipe(rest(lexer), String.match(BRACED_NAME));

  const afterName =
    start +
    Option.match(named, {
      onNone: Function.constant(2),
      onSome: (match) => {
        return match[0].length;
      },
    });

  advance(lexer, 2);

  const text = consumeBracketed(lexer, start, {
    brackets: '{}',
    depth: 1,
  });

  return Parameter.make({
    name: bracedName(named),
    parts: bracedParts(
      lexer,
      {
        afterName,
        text,
      },
      readExpansion,
    ),
    span: spanFrom(lexer, start),
    text,
  });
};

/**
 * What `${` at the cursor opens: bash 5.3's command substitution in braces, or a braced parameter expansion.
 */
const lexBraced = (lexer: Lexer, start: number, readExpansion: ExpansionReader): CommandSubstitution | Parameter => {
  if (BRACE_SUBSTITUTION.test(rest(lexer))) {
    return lexBraceSubstitution(lexer, start);
  }

  return lexBracedParameter(lexer, start, readExpansion);
};

/**
 * A parameter expansion without braces, such as `$HOME` or `$?`, or nothing when the dollar sign is plain text.
 */
const lexBareParameter = (lexer: Lexer, start: number) => {
  return Option.map(consume(lexer, BARE_PARAMETER), (match) => {
    return Parameter.make({
      name: match[1] ?? '',
      parts: [],
      span: spanFrom(lexer, start),
      text: match[0],
    });
  });
};

/**
 * A backtick command substitution, whose text, with its escapes removed, is parsed as a script of its own.
 */
const lexBacktickSubstitution = (lexer: Lexer, start: number) => {
  const inner = pipe(
    consume(lexer, BACKTICK_PAIR),
    Option.map((match) => {
      return match[1] ?? '';
    }),
    Option.getOrElse(() => {
      const text = pipe(rest(lexer), String.slice(1));

      moveTo(lexer, lexer.source.length);
      reportFailure(lexer, 'The backtick that starts here is never closed.', start);

      return text;
    }),
  );

  const nested = makeLexer(
    {
      ...lexer,
      backticks: 'substitution',
      callerOffset: backtickOffsets(lexer, start, inner),
      source: pipe(inner, String.replaceAll(BACKTICK_ESCAPE, '$1')),
    },
    lexer.failures,
  );

  return CommandSubstitution.make({
    backtick: true,
    script: lexer.parseNested(nested, 'text', 0),
    span: spanFrom(lexer, start),
    text: pipe(lexer.source, String.slice(start, position(lexer))),
  });
};

/**
 * The expansion or substitution at the cursor (`$((…))`, `$(…)`, `${ …; }`, `${…}`, `$name`, or a backtick pair unless
 * the caller withholds the backtick), or nothing when the cursor is at none.
 */
export const lexExpansion = (lexer: Lexer): Option.Option<Arithmetic | CommandSubstitution | Parameter> => {
  const start = position(lexer);

  if (isAt(lexer, '$((')) {
    return Option.some(lexArithmetic(lexer, start, lexExpansion));
  }

  if (isAt(lexer, '$(')) {
    return Option.some(lexDollarSubstitution(lexer, start));
  }

  if (isAt(lexer, '${')) {
    return Option.some(lexBraced(lexer, start, lexExpansion));
  }

  if (isAt(lexer, '`') && lexer.backticks === 'substitution') {
    return Option.some(lexBacktickSubstitution(lexer, start));
  }

  return lexBareParameter(lexer, start);
};

/**
 * The `((…))` whose first `(` ends at `opened` and whose inside closes `index` characters after its second, read from
 * the cursor as a word of one `Arithmetic` part.
 */
const arithmeticWord = (lexer: Lexer, opened: number, index: number) => {
  const start = opened - 1;
  const resume = opened + index + 2;

  moveTo(lexer, opened + 1);

  const parts = lexArithmeticParts(
    lexer,
    {
      end: opened + index,
      resume,
    },
    lexExpansion,
  );

  const span = spanFrom(lexer, start);

  return Word.make({
    parts: [
      Arithmetic.make({
        parts,
        span,
        text: pipe(lexer.source, String.slice(start, position(lexer))),
      }),
    ],
    span,
  });
};

/**
 * The arithmetic of an arithmetic command or `for` header, `((…))`, whose first `(` the cursor is right after, consumed
 * as a word of one `Arithmetic` part; or nothing, the cursor left where it is, when no second `(` follows or the
 * parentheses close as nested subshells (`((cd a && ls) | cat)`), which the shell then reads them as.
 */
export const lexArithmeticCommand = (lexer: Lexer): Option.Option<Word> => {
  const opened = position(lexer);
  const inside = pipe(rest(lexer), String.slice(1));

  return pipe(
    Option.liftPredicate(lexer, (at) => {
      return isAt(at, '(');
    }),
    Option.flatMap(() => {
      return closingIndex(lexer, inside, {
        brackets: '()',
        depth: 2,
      });
    }),
    Option.filter((index) => {
      return pipe(inside, String.charAt(index - 1), Option.contains(')'));
    }),
    Option.map((index) => {
      return arithmeticWord(lexer, opened, index);
    }),
  );
};

/**
 * A process substitution, `<(…)` or `>(…)`, whose script the parser reads up to its closing parenthesis.
 */
export const lexProcessSubstitution = (lexer: Lexer) => {
  const start = position(lexer);
  const direction = isAt(lexer, '<(') ? 'input' : 'output';

  advance(lexer, 2);

  const script = lexer.parseNested(lexer, 'parenthesis', start);

  return ProcessSubstitution.make({
    direction,
    script,
    span: spanFrom(lexer, start),
    text: pipe(lexer.source, String.slice(start, position(lexer))),
  });
};
