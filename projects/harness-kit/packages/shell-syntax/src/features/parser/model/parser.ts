import { Array, MutableList, MutableRef, Number, Option, Predicate } from 'effect';

import { collectUntilNone, type Lexer } from '#src/features/lexer/model/lexer.ts';
import { nextToken } from '#src/features/lexer/model/token-lexer.ts';
import type { Operator, Token } from '#src/features/lexer/model/token.ts';
import { SyntaxFailure } from '#src/features/syntax/model/parse-result.ts';
import { Span } from '#src/features/syntax/model/span.ts';
import type { Command, Script } from '#src/features/syntax/model/syntax-tree.ts';
import { plainWordText } from '#src/features/syntax/model/word-text.ts';
import { NODE_COST, spend } from '#src/features/syntax/model/work-meter.ts';

/**
 * What ends a nested script: the reserved words (`fi`, `done`, `}`) and operators (`)`, `;;`) its parent reads next.
 */
export interface Closers {
  readonly operators: readonly Operator[];
  readonly words: readonly string[];
}

/**
 * The closers of a script that runs to the end of its text.
 */
export const NO_CLOSERS: Closers = {
  operators: [],
  words: [],
};

/**
 * The two rules the grammar's parts call each other through: a script up to its closers, and one command.
 */
export interface Grammar {
  readonly command: (parser: Parser) => Command;
  readonly script: (parser: Parser, closers: Closers) => Script;
}

/**
 * The state of parsing one token stream: its lexer, the token read ahead, where the last token taken ends, and the
 * grammar.
 */
export interface Parser {
  readonly grammar: Grammar;
  readonly lastEnd: MutableRef.MutableRef<number>;
  readonly lexer: Lexer;
  readonly lookahead: MutableRef.MutableRef<Option.Option<Token>>;
}

/**
 * A parser that reads its tokens from a lexer.
 */
export const makeParser = (lexer: Lexer, grammar: Grammar): Parser => {
  return {
    grammar,
    lastEnd: MutableRef.make(lexer.callerOffset(MutableRef.get(lexer.cursor))),
    lexer,
    lookahead: MutableRef.make(Option.none()),
  };
};

/**
 * The next token, without taking it.
 */
export const peek = (parser: Parser) => {
  return Option.getOrElse(MutableRef.get(parser.lookahead), () => {
    const token = nextToken(parser.lexer);

    MutableRef.set(parser.lookahead, Option.some(token));

    return token;
  });
};

/**
 * Takes the next token.
 */
export const take = (parser: Parser) => {
  const token = peek(parser);

  MutableRef.set(parser.lookahead, Option.none());
  MutableRef.set(parser.lastEnd, token.span.end);

  return token;
};

/**
 * The reserved word a token is, or `''` when it is no plain word.
 */
export const reservedWord = (token: Token) => {
  if (!Predicate.isTagged(token, 'Word')) {
    return '';
  }

  return plainWordText(token.word);
};

/**
 * Whether a token is one of some reserved words.
 */
export const isReserved = (token: Token, words: readonly string[]) => {
  return Array.contains(words, reservedWord(token));
};

/**
 * The operator a token is, when it is one of some operators.
 */
export const matchOperator = <Matched extends Operator>(token: Token, operators: readonly Matched[]) => {
  return Array.findFirst(operators, (operator) => {
    return Predicate.isTagged(token, 'Operator') && token.operator === operator;
  });
};

/**
 * Whether a token is one of some operators.
 */
export const isOperator = (token: Token, operators: readonly Operator[]) => {
  return Option.isSome(matchOperator(token, operators));
};

/**
 * Whether a token closes the script being parsed.
 */
export const isCloser = (token: Token, closers: Closers) => {
  if (Predicate.isTagged(token, 'End')) {
    return true;
  }

  return isOperator(token, closers.operators) || isReserved(token, closers.words);
};

/**
 * Records a failure at a span.
 */
export const reportFailure = (parser: Parser, message: string, span: Span) => {
  MutableList.append(
    parser.lexer.failures,
    SyntaxFailure.make({
      message,
      span,
    }),
  );
};

/**
 * Reads, straight from the lexer, text the tokens cannot carry, such as the inside of `((…))`, after the token read
 * ahead: when `read` takes it, that token is dropped and the last token taken ends where `read` stopped. `read` leaves
 * the cursor where it is when it gives nothing.
 */
export const takeLexed = <Value>(parser: Parser, read: (lexer: Lexer) => Option.Option<Value>) => {
  peek(parser);

  return Option.map(read(parser.lexer), (value) => {
    MutableRef.set(parser.lookahead, Option.none());
    MutableRef.set(parser.lastEnd, parser.lexer.callerOffset(MutableRef.get(parser.lexer.cursor)));

    return value;
  });
};

/**
 * Takes the next token when it is a reserved word, and tells whether it did.
 */
export const takeReserved = (parser: Parser, word: string) => {
  const found = isReserved(peek(parser), [word]);

  if (found) {
    take(parser);
  }

  return found;
};

/**
 * Takes the next token when it is one of some operators, and tells whether it did.
 */
export const takeOperator = (parser: Parser, operators: readonly Operator[]) => {
  const found = isOperator(peek(parser), operators);

  if (found) {
    take(parser);
  }

  return found;
};

/**
 * Takes the next token when it is a reserved word, and records a failure when it is not.
 */
export const expectReserved = (parser: Parser, word: string, opened: string) => {
  const token = peek(parser);

  if (!takeReserved(parser, word)) {
    reportFailure(parser, `Expected \`${word}\` to close the \`${opened}\`.`, token.span);
  }
};

/**
 * Takes the next token when it is an operator, and records a failure when it is not.
 */
export const expectOperator = (parser: Parser, operator: Operator, opened: string) => {
  const token = peek(parser);

  if (!takeOperator(parser, [operator])) {
    reportFailure(parser, `Expected \`${operator}\` to close the \`${opened}\`.`, token.span);
  }
};

/**
 * What `read` reads when a check found it there, such as a token a parser took, or nothing.
 */
export const readIf = <Value>(found: boolean, read: () => Value): Option.Option<Value> => {
  if (!found) {
    return Option.none();
  }

  return Option.some(read());
};

/**
 * Takes the newlines at the head of the stream.
 */
export const skipNewlines = (parser: Parser) => {
  collectUntilNone(() => {
    return readIf(Predicate.isTagged(peek(parser), 'Newline'), () => {
      return take(parser);
    });
  });
};

/**
 * The span from an offset to the end of the last token taken. Every node the parser makes stands in one, so it takes
 * what making them costs.
 */
export const spanSince = (parser: Parser, start: number) => {
  spend(parser.lexer.meter, NODE_COST, 'parsing');

  return Span.make({
    end: Number.max(start, MutableRef.get(parser.lastEnd)),
    start,
  });
};
