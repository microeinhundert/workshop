import { Function, Option, pipe, Predicate, Struct } from 'effect';

import { type HeredocBody, readHeredocBody } from '#src/features/lexer/model/heredoc-reader.ts';
import { collectUntilNone } from '#src/features/lexer/model/lexer.ts';
import { nextLineStart } from '#src/features/lexer/model/token-lexer.ts';
import type { Operator, Token } from '#src/features/lexer/model/token.ts';
import { matchOperator, type Parser, peek, reportFailure, spanSince, take } from '#src/features/parser/model/parser.ts';
import { emptySpanAt } from '#src/features/syntax/model/span.ts';
import { type AnyRedirection, Heredoc, HereString, Redirection, Word } from '#src/features/syntax/model/syntax-tree.ts';
import { isQuotedWord, wordText } from '#src/features/syntax/model/word-text.ts';

/**
 * The operators of a redirection to or from a file.
 */
type FileOperator = '&>' | '&>>' | '<&' | '<' | '<>' | '>&' | '>' | '>>' | '>|';

/**
 * The operators of a redirection to or from a file.
 */
const FILE_OPERATORS: readonly FileOperator[] = ['<', '>', '>>', '>|', '<>', '<&', '>&', '&>', '&>>'];

/**
 * The operators of a heredoc.
 */
const HEREDOC_OPERATORS: readonly ('<<' | '<<-')[] = ['<<', '<<-'];

/**
 * The operators that start a redirection.
 */
export const REDIRECTION_OPERATORS: readonly Operator[] = [...FILE_OPERATORS, ...HEREDOC_OPERATORS, '<<<'];

/**
 * The word after a redirection operator; a missing one records a failure and reads as an empty word.
 */
const parseTarget = (parser: Parser, operator: Token) => {
  const token = peek(parser);

  if (Predicate.isTagged(token, 'Word')) {
    take(parser);

    return token.word;
  }

  reportFailure(parser, 'Expected a word after the redirection.', operator.span);

  return Word.make({
    parts: [],
    span: emptySpanAt(token.span.start),
  });
};

/**
 * The parts of a heredoc's body, none when its delimiter never arrives.
 */
const bodyParts = (body: Option.Option<HeredocBody>) => {
  return Option.match(body, {
    onNone: Function.constant([]),
    onSome: Struct.get('parts'),
  });
};

/**
 * A heredoc: its delimiter and the body the lexer reads below the line.
 */
const parseHeredoc = (parser: Parser, operator: Token, descriptor: Option.Option<number>) => {
  const stripTabs = Option.isSome(matchOperator(operator, ['<<-']));
  const target = parseTarget(parser, operator);
  const delimiter = wordText(target);
  const quoted = isQuotedWord(target);

  const body = readHeredocBody(
    parser.lexer,
    {
      delimiter,
      quoted,
      stripTabs,
    },
    nextLineStart(parser.lexer),
  );

  return Heredoc.make({
    body: Option.map(body, ({ body: text }) => {
      return text;
    }),
    bodySpan: Option.map(body, ({ bodySpan }) => {
      return bodySpan;
    }),
    delimiter,
    descriptor,
    parts: bodyParts(body),
    quoted,
    span: spanSince(parser, operator.span.start),
    stripTabs,
  });
};

/**
 * The redirection the operator at the head of the stream starts, with its file descriptor number.
 */
const parseRedirectionAfter = (parser: Parser, descriptor: Option.Option<number>, start: number): AnyRedirection => {
  const operator = take(parser);

  if (Option.isSome(matchOperator(operator, HEREDOC_OPERATORS))) {
    return parseHeredoc(parser, operator, descriptor);
  }

  if (Option.isSome(matchOperator(operator, ['<<<']))) {
    const word = parseTarget(parser, operator);

    return HereString.make({
      descriptor,
      span: spanSince(parser, start),
      word,
    });
  }

  const target = parseTarget(parser, operator);

  return Redirection.make({
    descriptor,
    operator: Option.getOrElse(matchOperator(operator, FILE_OPERATORS), Function.constant('>')),
    span: spanSince(parser, start),
    target,
  });
};

/**
 * The redirection at the head of the stream, or nothing when no redirection starts there.
 */
export const parseRedirection = (parser: Parser): Option.Option<AnyRedirection> => {
  const token = peek(parser);

  if (Predicate.isTagged(token, 'IoNumber')) {
    take(parser);

    return Option.some(parseRedirectionAfter(parser, Option.some(token.descriptor), token.span.start));
  }

  return pipe(
    matchOperator(token, REDIRECTION_OPERATORS),
    Option.map(() => {
      return parseRedirectionAfter(parser, Option.none(), token.span.start);
    }),
  );
};

/**
 * The redirections at the head of the stream, such as those after a compound command.
 */
export const parseRedirections = (parser: Parser) => {
  return collectUntilNone(() => {
    return parseRedirection(parser);
  });
};
