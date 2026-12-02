import { Array, Option, pipe } from 'effect';

import { lexArithmeticCommand } from '#src/features/lexer/model/expansions.ts';
import { collectUntilNone } from '#src/features/lexer/model/lexer.ts';
import { expectOperator, expectReserved, isOperator, isReserved, type Parser, peek, readIf, spanSince, take, takeLexed, takeReserved } from '#src/features/parser/model/parser.ts';
import { parseRedirections } from '#src/features/parser/model/redirection-parser.ts';
import { ArithmeticCommand, Branch, Group, If, Loop, Subshell } from '#src/features/syntax/model/syntax-tree.ts';

/**
 * A script up to some reserved words.
 */
export const scriptUntil = (parser: Parser, words: readonly string[]) => {
  return parser.grammar.script(parser, {
    operators: [],
    words,
  });
};

/**
 * The `((…))` at the head of the stream, taken, as a word of one `Arithmetic` part: nothing when the head is no `(`,
 * or its parentheses close as nested subshells.
 */
export const takeArithmetic = (parser: Parser) => {
  return pipe(
    Option.liftPredicate(peek(parser), (token) => {
      return isOperator(token, ['(']);
    }),
    Option.flatMap(() => {
      return takeLexed(parser, lexArithmeticCommand);
    }),
  );
};

/**
 * An arithmetic command, `((…))`, when one is at the head of the stream.
 */
export const parseArithmeticCommand = (parser: Parser) => {
  const start = peek(parser).span.start;

  return Option.map(takeArithmetic(parser), (expression) => {
    return ArithmeticCommand.make({
      expression,
      redirections: parseRedirections(parser),
      span: spanSince(parser, start),
    });
  });
};

/**
 * A subshell, `( … )`.
 */
export const parseSubshell = (parser: Parser) => {
  const start = take(parser).span.start;

  const body = parser.grammar.script(parser, {
    operators: [')'],
    words: [],
  });

  expectOperator(parser, ')', '(');

  return Subshell.make({
    body,
    redirections: parseRedirections(parser),
    span: spanSince(parser, start),
  });
};

/**
 * A group, `{ …; }`.
 */
export const parseGroup = (parser: Parser) => {
  const start = take(parser).span.start;
  const body = scriptUntil(parser, ['}']);

  expectReserved(parser, '}', '{');

  return Group.make({
    body,
    redirections: parseRedirections(parser),
    span: spanSince(parser, start),
  });
};

/**
 * One `if` or `elif` branch, after its keyword: the condition up to `then` and the body up to the next branch.
 */
const parseBranch = (parser: Parser) => {
  const condition = scriptUntil(parser, ['then']);

  expectReserved(parser, 'then', 'if');

  return Branch.make({
    body: scriptUntil(parser, ['elif', 'else', 'fi']),
    condition,
  });
};

/**
 * An `if` command with its `elif` branches and its `else` body.
 */
export const parseIf = (parser: Parser) => {
  const start = take(parser).span.start;
  const first = parseBranch(parser);

  const others = collectUntilNone(() => {
    return readIf(takeReserved(parser, 'elif'), () => {
      return parseBranch(parser);
    });
  });

  const otherwise = readIf(takeReserved(parser, 'else'), () => {
    return scriptUntil(parser, ['fi']);
  });

  expectReserved(parser, 'fi', 'if');

  return If.make({
    branches: Array.prepend(others, first),
    otherwise,
    redirections: parseRedirections(parser),
    span: spanSince(parser, start),
  });
};

/**
 * A `while` or `until` loop.
 */
export const parseLoop = (parser: Parser) => {
  const opener = take(parser);
  const keyword = isReserved(opener, ['until']) ? 'until' : 'while';
  const condition = scriptUntil(parser, ['do']);

  expectReserved(parser, 'do', keyword);

  const body = scriptUntil(parser, ['done']);

  expectReserved(parser, 'done', keyword);

  return Loop.make({
    body,
    condition,
    keyword,
    redirections: parseRedirections(parser),
    span: spanSince(parser, opener.span.start),
  });
};
