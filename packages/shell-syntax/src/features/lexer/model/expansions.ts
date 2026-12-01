import { Array, Function, Number, Option, pipe, String } from 'effect';

import { advance, consume, isAt, type Lexer, makeLexer, moveTo, position, reportFailure, rest, spanFrom } from '#src/features/lexer/model/lexer.ts';
import { CommandSubstitution, ProcessSubstitution } from '#src/features/syntax/model/syntax-tree.ts';
import { Arithmetic, Parameter } from '#src/features/syntax/model/word-parts.ts';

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
    return lexer.callerOffset(
      start +
        1 +
        offset +
        Array.countBy(removed, (escaped) => {
          return escaped < offset;
        }),
    );
  };
};

/**
 * The offset of the character that closes a bracket the text is already `depth` brackets inside, or nothing when it
 * never closes.
 */
const closingIndex = (text: string, brackets: string, depth: number) => {
  const characters = pipe(text, String.split(''));

  const depths = Array.scan(characters, depth, (open, character) => {
    if (character === brackets[0]) {
      return Number.increment(open);
    }

    if (character === brackets[1]) {
      return Number.decrement(open);
    }

    return open;
  });

  return pipe(
    Array.findFirstIndex(depths, (open) => {
      return open === 0;
    }),
    Option.map(Number.decrement),
  );
};

/**
 * How an expansion in brackets opens: its two brackets and how many of them it opens with, two for `$((`.
 */
interface Bracketing {
  readonly brackets: string;
  readonly depth: number;
}

/**
 * Consumes text up to the bracket that closes it, recording a failure when it never closes, and gives the source text
 * from `start`.
 */
const consumeBracketed = (lexer: Lexer, start: number, { brackets, depth }: Bracketing) => {
  const opened = position(lexer);

  Option.match(closingIndex(rest(lexer), brackets, depth), {
    onNone: () => {
      moveTo(lexer, lexer.source.length);
      reportFailure(lexer, `The ${pipe(lexer.source, String.slice(start, opened))} that starts here is never closed.`, start);
    },
    onSome: (index) => {
      advance(lexer, index + 1);
    },
  });

  return pipe(lexer.source, String.slice(start, position(lexer)));
};

/**
 * An arithmetic expansion, `$((…))`.
 */
const lexArithmetic = (lexer: Lexer, start: number) => {
  advance(lexer, 3);

  const text = consumeBracketed(lexer, start, {
    brackets: '()',
    depth: 2,
  });

  return Arithmetic.make({
    span: spanFrom(lexer, start),
    text,
  });
};

/**
 * A command substitution, `$(…)`, whose script the parser reads up to its closing parenthesis.
 */
const lexDollarSubstitution = (lexer: Lexer, start: number) => {
  advance(lexer, 2);

  const script = lexer.parseNested(lexer, 'parenthesis');

  return CommandSubstitution.make({
    backtick: false,
    script,
    span: spanFrom(lexer, start),
    text: pipe(lexer.source, String.slice(start, position(lexer))),
  });
};

/**
 * A braced parameter expansion, `${…}`.
 */
const lexBracedParameter = (lexer: Lexer, start: number) => {
  const name = pipe(
    rest(lexer),
    String.match(BRACED_NAME),
    Option.flatMapNullishOr((match) => {
      return match[1];
    }),
  );

  advance(lexer, 2);

  const text = consumeBracketed(lexer, start, {
    brackets: '{}',
    depth: 1,
  });

  return Parameter.make({
    name: Option.getOrElse(name, Function.constant('')),
    span: spanFrom(lexer, start),
    text,
  });
};

/**
 * A parameter expansion without braces, such as `$HOME` or `$?`, or nothing when the dollar sign is plain text.
 */
const lexBareParameter = (lexer: Lexer, start: number) => {
  return Option.map(consume(lexer, BARE_PARAMETER), (match) => {
    return Parameter.make({
      name: match[1] ?? '',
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
    script: lexer.parseNested(nested, 'text'),
    span: spanFrom(lexer, start),
    text: pipe(lexer.source, String.slice(start, position(lexer))),
  });
};

/**
 * The expansion or substitution at the cursor (`$((…))`, `$(…)`, `${…}`, `$name`, or a backtick pair unless the
 * caller withholds the backtick), or nothing when the cursor is at none.
 */
export const lexExpansion = (lexer: Lexer): Option.Option<Arithmetic | CommandSubstitution | Parameter> => {
  const start = position(lexer);

  if (isAt(lexer, '$((')) {
    return Option.some(lexArithmetic(lexer, start));
  }

  if (isAt(lexer, '$(')) {
    return Option.some(lexDollarSubstitution(lexer, start));
  }

  if (isAt(lexer, '${')) {
    return Option.some(lexBracedParameter(lexer, start));
  }

  if (isAt(lexer, '`') && lexer.backticks === 'substitution') {
    return Option.some(lexBacktickSubstitution(lexer, start));
  }

  return lexBareParameter(lexer, start);
};

/**
 * The text of an arithmetic command or `for` header, `((…))`, whose first `(` the cursor is right after, consumed; or
 * nothing, the cursor left where it is, when no second `(` follows or the parentheses close as nested subshells
 * (`((cd a && ls) | cat)`), which the shell then reads them as.
 */
export const lexArithmeticCommand = (lexer: Lexer): Option.Option<string> => {
  const start = position(lexer) - 1;
  const inside = pipe(rest(lexer), String.slice(1));

  return pipe(
    Option.liftPredicate(lexer, (opened) => {
      return isAt(opened, '(');
    }),
    Option.flatMap(() => {
      return closingIndex(inside, '()', 2);
    }),
    Option.filter((index) => {
      return pipe(inside, String.charAt(index - 1), Option.contains(')'));
    }),
    Option.map((index) => {
      advance(lexer, index + 2);

      return pipe(lexer.source, String.slice(start, position(lexer)));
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

  const script = lexer.parseNested(lexer, 'parenthesis');

  return ProcessSubstitution.make({
    direction,
    script,
    span: spanFrom(lexer, start),
    text: pipe(lexer.source, String.slice(start, position(lexer))),
  });
};
