import { Array, Option, pipe, Predicate } from 'effect';

import { collectUntilNone } from '#src/features/lexer/model/lexer.ts';
import type { Token } from '#src/features/lexer/model/token.ts';
import { scriptUntil, takeArithmetic } from '#src/features/parser/model/compound-parser.ts';
import { expectOperator, expectReserved, isReserved, type Parser, peek, readIf, reportFailure, skipNewlines, spanSince, take, takeOperator, takeReserved } from '#src/features/parser/model/parser.ts';
import { parseRedirections } from '#src/features/parser/model/redirection-parser.ts';
import { emptySpanAt } from '#src/features/syntax/model/span.ts';
import { ArithmeticFor, Case, CaseArm, type Command, For, SimpleCommand, Word } from '#src/features/syntax/model/syntax-tree.ts';
import { Literal } from '#src/features/syntax/model/word-parts.ts';
import { wordText } from '#src/features/syntax/model/word-text.ts';

/**
 * The operators that end a `case` arm.
 */
const ARM_ENDS: readonly (';&' | ';;&' | ';;')[] = [';;', ';&', ';;&'];

/**
 * The word at the head of the stream, taken, or nothing when the next token is no word.
 */
const takeWord = (parser: Parser) => {
  const token = peek(parser);

  if (!Predicate.isTagged(token, 'Word')) {
    return Option.none();
  }

  take(parser);

  return Option.some(token.word);
};

/**
 * The word a clause needs at the head of the stream; a missing one records a failure and reads as an empty word.
 */
const requireWord = (parser: Parser, what: string) => {
  return Option.getOrElse(takeWord(parser), () => {
    const token = peek(parser);

    reportFailure(parser, `Expected ${what}.`, token.span);

    return Word.make({
      parts: [],
      span: emptySpanAt(token.span.start),
    });
  });
};

/**
 * The words after the `in` of a `for` loop, and the separator after them; nothing without `in`.
 */
const parseForItems = (parser: Parser) => {
  skipNewlines(parser);

  const items = takeReserved(parser, 'in')
    ? Option.some(
        collectUntilNone(() => {
          return takeWord(parser);
        }),
      )
    : Option.none();

  takeOperator(parser, [';']);
  skipNewlines(parser);

  return items;
};

/**
 * The keyword of a loop over words.
 */
type WordLoopKeyword = typeof For.fields.keyword.Type;

/**
 * The body of a `for` or `select` loop after its header, from `do` to `done`.
 */
const parseForBody = (parser: Parser, keyword: WordLoopKeyword) => {
  expectReserved(parser, 'do', keyword);

  const body = scriptUntil(parser, ['done']);

  expectReserved(parser, 'done', keyword);

  return body;
};

/**
 * A C-style `for` loop after its `for`: its `((…))` header and its body.
 */
const parseArithmeticFor = (parser: Parser, start: number, header: Word): Command => {
  takeOperator(parser, [';']);
  skipNewlines(parser);

  return ArithmeticFor.make({
    body: parseForBody(parser, 'for'),
    header,
    redirections: parseRedirections(parser),
    span: spanSince(parser, start),
  });
};

/**
 * A `for` or `select` loop over words after its keyword: its variable, the words after `in` and its body.
 */
const parseWordFor = (parser: Parser, start: number, keyword: WordLoopKeyword): Command => {
  const variable = wordText(requireWord(parser, `the name of the \`${keyword}\` variable`));
  const items = parseForItems(parser);

  return For.make({
    body: parseForBody(parser, keyword),
    items,
    keyword,
    redirections: parseRedirections(parser),
    span: spanSince(parser, start),
    variable,
  });
};

/**
 * A `for` loop: a C-style one, `for ((…))`, or one over words.
 */
export const parseFor = (parser: Parser) => {
  const start = take(parser).span.start;

  return Option.match(takeArithmetic(parser), {
    onNone: () => {
      return parseWordFor(parser, start, 'for');
    },
    onSome: (header) => {
      return parseArithmeticFor(parser, start, header);
    },
  });
};

/**
 * A `select` loop: its variable, the words of its menu after `in` and its body.
 */
export const parseSelect = (parser: Parser) => {
  return parseWordFor(parser, take(parser).span.start, 'select');
};

/**
 * The patterns of a `case` arm, after its optional `(` and up to its `)`.
 */
const parsePatterns = (parser: Parser) => {
  takeOperator(parser, ['(']);

  const first = requireWord(parser, 'a `case` pattern');

  const others = collectUntilNone(() => {
    return readIf(takeOperator(parser, ['|']), () => {
      return requireWord(parser, 'a `case` pattern');
    });
  });

  expectOperator(parser, ')', 'case pattern');

  return Array.prepend(others, first);
};

/**
 * The next arm of a `case` command, or nothing at its `esac` or the end of the text.
 */
const nextArm = (parser: Parser) => {
  skipNewlines(parser);

  const token = peek(parser);

  if (Predicate.isTagged(token, 'End') || isReserved(token, ['esac'])) {
    return Option.none();
  }

  const patterns = parsePatterns(parser);

  const body = parser.grammar.script(parser, {
    operators: ARM_ENDS,
    words: ['esac'],
  });

  takeOperator(parser, ARM_ENDS);

  return Option.some(
    CaseArm.make({
      body,
      patterns,
    }),
  );
};

/**
 * A `case` command: the word it matches and its arms up to `esac`.
 */
export const parseCase = (parser: Parser) => {
  const start = take(parser).span.start;
  const subject = requireWord(parser, 'the word a `case` matches');

  skipNewlines(parser);
  expectReserved(parser, 'in', 'case');

  const arms = collectUntilNone(() => {
    return nextArm(parser);
  });

  expectReserved(parser, 'esac', 'case');

  return Case.make({
    arms,
    redirections: parseRedirections(parser),
    span: spanSince(parser, start),
    subject,
  });
};

/**
 * The text of a token inside `[[ … ]]`, where operators such as `&&` and `<` are words of the test.
 */
const testWord = (token: Token) => {
  if (Predicate.isTagged(token, 'Word')) {
    return Option.some(token.word);
  }

  if (!Predicate.isTagged(token, 'Operator')) {
    return Option.none();
  }

  return Option.some(
    Word.make({
      parts: [
        Literal.make({
          span: token.span,
          text: token.operator,
        }),
      ],
      span: token.span,
    }),
  );
};

/**
 * A conditional command, `[[ … ]]`, read as a simple command whose words run up to the closing `]]`.
 */
export const parseTestCommand = (parser: Parser) => {
  const start = peek(parser).span.start;

  const words = Array.unfold(false, (closed) => {
    const token = peek(parser);

    return pipe(
      testWord(token),
      Option.filter(() => {
        return !closed;
      }),
      Option.map((word): readonly [Word, boolean] => {
        take(parser);

        return [word, isReserved(token, [']]'])];
      }),
    );
  });

  return SimpleCommand.make({
    assignments: [],
    redirections: parseRedirections(parser),
    span: spanSince(parser, start),
    words,
  });
};
