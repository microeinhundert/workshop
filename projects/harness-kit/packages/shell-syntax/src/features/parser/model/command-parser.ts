import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Function, Option, pipe, Predicate } from 'effect';

import { parseCase, parseFor, parseSelect, parseTestCommand } from '#src/features/parser/model/clause-parser.ts';
import { parseArithmeticCommand, parseGroup, parseIf, parseLoop, parseSubshell } from '#src/features/parser/model/compound-parser.ts';
import { expectOperator, isOperator, type Parser, peek, reservedWord, skipNewlines, spanSince, take, takeOperator } from '#src/features/parser/model/parser.ts';
import { parseSimpleCommand } from '#src/features/parser/model/simple-command-parser.ts';
import { AndOr, type Command, FunctionDefinition, Pipeline, Script, type SimpleCommand, Statement } from '#src/features/syntax/model/syntax-tree.ts';
import { wordText } from '#src/features/syntax/model/word-text.ts';

/**
 * A script of one command, such as the body of a function.
 */
const scriptOf = (command: Command) => {
  const pipeline = Pipeline.make({
    commands: [command],
    negated: false,
    pipes: [],
    span: command.span,
  });

  return Script.make({
    span: command.span,
    statements: [
      Statement.make({
        background: false,
        body: AndOr.make({
          operators: [],
          pipelines: [pipeline],
          span: command.span,
        }),
        span: command.span,
      }),
    ],
  });
};

/**
 * The body of a function definition after its name, and the definition.
 */
const parseFunctionBody = (parser: Parser, name: string, start: number) => {
  skipNewlines(parser);

  const body = parser.grammar.command(parser);

  return FunctionDefinition.make({
    body: scriptOf(body),
    name,
    span: spanSince(parser, start),
  });
};

/**
 * A function definition that starts with `function`: `function name { …; }` or `function name() { …; }`.
 */
const parseFunctionKeyword = (parser: Parser): Command => {
  const start = take(parser).span.start;
  const token = peek(parser);
  const name = Predicate.isTagged(token, 'Word') ? wordText(token.word) : '';

  if (Predicate.isTagged(token, 'Word')) {
    take(parser);
  }

  if (takeOperator(parser, ['('])) {
    expectOperator(parser, ')', '(');
  }

  return parseFunctionBody(parser, name, start);
};

/**
 * The only word of a simple command that has nothing else, which a `(` after it makes the name of a function.
 */
const loneWord = (command: SimpleCommand) => {
  return pipe(
    Array.head(command.words),
    Option.filter(() => {
      return Array.isReadonlyArrayEmpty([...command.assignments, ...command.redirections, ...Array.drop(command.words, 1)]);
    }),
  );
};

/**
 * A simple command, or the definition of a function when a lone word is followed by `()`.
 */
const parseSimpleOrFunction = (parser: Parser): Command => {
  const command = parseSimpleCommand(parser);

  return pipe(
    loneWord(command),
    Option.filter(() => {
      return isOperator(peek(parser), ['(']);
    }),
    Option.match({
      onNone: Function.constant(command),
      onSome: (name) => {
        take(parser);
        expectOperator(parser, ')', 'function name (');

        return parseFunctionBody(parser, wordText(name), command.span.start);
      },
    }),
  );
};

/**
 * The parsers of the commands that start with a reserved word, by that word.
 */
const COMPOUND_PARSERS = LookupTable.make({
  '[[': parseTestCommand,
  case: parseCase,
  for: parseFor,
  function: parseFunctionKeyword,
  if: parseIf,
  select: parseSelect,
  until: parseLoop,
  while: parseLoop,
  '{': parseGroup,
});

/**
 * The command at the head of the stream: a subshell, a compound command its reserved word starts, a function
 * definition or a simple command.
 */
export const parseCommand = (parser: Parser): Command => {
  const token = peek(parser);

  if (isOperator(token, ['('])) {
    return Option.getOrElse(parseArithmeticCommand(parser), () => {
      return parseSubshell(parser);
    });
  }

  const parse = Option.getOrElse(COMPOUND_PARSERS.lookup(reservedWord(token)), Function.constant(parseSimpleOrFunction));

  return parse(parser);
};
