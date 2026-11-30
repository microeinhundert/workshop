import { Array, Option, Predicate } from 'effect';

import { collectUntilNone } from '#src/features/lexer/model/lexer.ts';
import type { Operator, Token } from '#src/features/lexer/model/token.ts';
import { type Closers, isCloser, isOperator, isReserved, matchOperator, type Parser, peek, reportFailure, skipNewlines, spanSince, take } from '#src/features/parser/model/parser.ts';
import { emptySpanAt } from '#src/features/syntax/model/span.ts';
import { AndOr, Pipeline, Script, Statement } from '#src/features/syntax/model/syntax-tree.ts';

/**
 * The operators a command can start with: a subshell's parenthesis and the redirections.
 */
const COMMAND_START_OPERATORS: readonly Operator[] = ['(', '<', '>', '>>', '>|', '<>', '<&', '>&', '&>', '&>>', '<<', '<<-', '<<<'];

/**
 * The reserved words that only close a compound command, which no command starts with.
 */
const CLOSING_WORDS: readonly string[] = ['then', 'elif', 'else', 'fi', 'do', 'done', 'esac', '}'];

/**
 * The operators that join a pipeline's commands.
 */
const PIPES: readonly ('|&' | '|')[] = ['|', '|&'];

/**
 * The operators that join pipelines into an and-or list.
 */
const AND_OR: readonly ('&&' | '||')[] = ['&&', '||'];

/**
 * One link of a chain: the operator that joins it to the one before, and what follows the operator.
 */
interface Link<Joined, Node> {
  readonly node: Node;
  readonly operator: Joined;
}

/**
 * Whether a token can start a command.
 */
const startsCommand = (token: Token) => {
  if (Predicate.isTagged(token, 'Operator')) {
    return isOperator(token, COMMAND_START_OPERATORS);
  }

  return !Predicate.isTagged(token, 'Newline') && !isReserved(token, CLOSING_WORDS);
};

/**
 * The links of a chain joined by one of some operators: after each operator and the newlines that may follow it, the
 * node `parseNode` reads.
 */
const parseLinks = <Joined extends Operator, Node>(parser: Parser, operators: readonly Joined[], parseNode: (parser: Parser) => Node) => {
  return collectUntilNone((): Option.Option<Link<Joined, Node>> => {
    return Option.map(matchOperator(peek(parser), operators), (operator) => {
      take(parser);
      skipNewlines(parser);

      return {
        node: parseNode(parser),
        operator,
      };
    });
  });
};

/**
 * The nodes of a chain: the first and the one of each link.
 */
const chainNodes = <Joined, Node>(first: Node, links: readonly Link<Joined, Node>[]) => {
  return Array.prepend(
    Array.map(links, ({ node }) => {
      return node;
    }),
    first,
  );
};

/**
 * The operators of a chain's links.
 */
const chainOperators = <Joined, Node>(links: readonly Link<Joined, Node>[]) => {
  return Array.map(links, ({ operator }) => {
    return operator;
  });
};

/**
 * A pipeline: commands joined by `|` or `|&`, negated by a leading `!`.
 */
const parsePipeline = (parser: Parser) => {
  const start = peek(parser).span.start;
  const negated = isReserved(peek(parser), ['!']);

  if (negated) {
    take(parser);
  }

  const first = parser.grammar.command(parser);
  const links = parseLinks(parser, PIPES, parser.grammar.command);

  return Pipeline.make({
    commands: chainNodes(first, links),
    negated,
    pipes: chainOperators(links),
    span: spanSince(parser, start),
  });
};

/**
 * Pipelines joined by `&&` and `||`.
 */
const parseAndOr = (parser: Parser) => {
  const start = peek(parser).span.start;
  const first = parsePipeline(parser);
  const links = parseLinks(parser, AND_OR, parsePipeline);

  return AndOr.make({
    operators: chainOperators(links),
    pipelines: chainNodes(first, links),
    span: spanSince(parser, start),
  });
};

/**
 * A statement and the `;`, `&` or newline that ends it; a statement followed by anything else records a failure.
 */
const parseStatement = (parser: Parser, closers: Closers) => {
  const start = peek(parser).span.start;
  const body = parseAndOr(parser);
  const end = peek(parser);
  const background = isOperator(end, ['&']);

  if (isOperator(end, [';', '&']) || Predicate.isTagged(end, 'Newline')) {
    take(parser);
  } else if (!isCloser(end, closers)) {
    reportFailure(parser, 'Expected `;`, `&` or a newline after the command.', end.span);
  }

  return Statement.make({
    background,
    body,
    span: spanSince(parser, start),
  });
};

/**
 * The next statement of a script, nothing for a token no command starts with (taken, with a failure recorded), or
 * nothing at all at the script's end.
 */
const nextStatement = (parser: Parser, closers: Closers): Option.Option<Option.Option<Statement>> => {
  skipNewlines(parser);

  const token = peek(parser);

  if (isCloser(token, closers)) {
    return Option.none();
  }

  if (!startsCommand(token)) {
    take(parser);
    reportFailure(parser, 'No command starts with this token here.', token.span);

    return Option.some(Option.none());
  }

  return Option.some(Option.some(parseStatement(parser, closers)));
};

/**
 * A script: its statements up to one of its closers or the end of the text.
 */
export const parseScript = (parser: Parser, closers: Closers) => {
  const start = peek(parser).span.start;

  const statements = Array.getSomes(
    collectUntilNone(() => {
      return nextStatement(parser, closers);
    }),
  );

  return Script.make({
    span: Array.isReadonlyArrayEmpty(statements) ? emptySpanAt(start) : spanSince(parser, start),
    statements,
  });
};
