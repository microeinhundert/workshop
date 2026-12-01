import { Array, Function, Match, MutableRef, Option, pipe, Result, Schema, String } from 'effect';

import { type BacktickReading, makeLexer, type NestedEnd, type NestedParser, reportFailure as reportLexerFailure } from '#src/features/lexer/model/lexer.ts';
import { parseCommand } from '#src/features/parser/model/command-parser.ts';
import { type Closers, type Grammar, makeParser, NO_CLOSERS, type Parser, takeOperator, takeReserved } from '#src/features/parser/model/parser.ts';
import { parseScript } from '#src/features/parser/model/script-parser.ts';
import { Parsed, type ParseResult, Partial, SyntaxFailure } from '#src/features/syntax/model/parse-result.ts';
import { emptySpanAt } from '#src/features/syntax/model/span.ts';
import { Script } from '#src/features/syntax/model/syntax-tree.ts';

/**
 * How to parse a text: whether a backtick starts a command substitution, as a shell reads it, or is plain text, which
 * keeps backticked prose in a commit message inert.
 */
export interface ParseOptions {
  readonly backticks: BacktickReading;
}

/**
 * Parsing as a shell parses.
 */
const SHELL_OPTIONS: ParseOptions = {
  backticks: 'substitution',
};

/**
 * The grammar every parser of a text shares.
 */
const GRAMMAR: Grammar = {
  command: parseCommand,
  script: parseScript,
};

/**
 * The script of a nested substitution up to its `closers`, whose token `close` takes and tells whether it found; a
 * substitution that never closes records a failure naming how it opened, `opened`, at `start`.
 */
const closedScript = (parser: Parser, { close, closers, opened, start }: NestedClosing) => {
  const script = parseScript(parser, closers);

  if (!close()) {
    reportLexerFailure(parser.lexer, `The ${opened} that starts here is never closed.`, start);
  }

  return script;
};

/**
 * How a nested substitution closes: the tokens that end its script, `close`, which takes the closing one and tells
 * whether it found it, and how and where it opened.
 */
interface NestedClosing {
  readonly close: () => boolean;
  readonly closers: Closers;
  readonly opened: string;
  readonly start: number;
}

/**
 * How bash 5.3's `${ …; }` or `${| …; }` that started at `start` closes: at a `}`.
 */
const braceClosing = (parser: Parser, start: number): NestedClosing => {
  return {
    close: () => {
      return takeReserved(parser, '}');
    },
    closers: {
      operators: [],
      words: ['}'],
    },
    opened: '${',
    start,
  };
};

/**
 * How the `$(…)` or `<(…)` that started at `start` closes: at a `)`.
 */
const parenthesisClosing = (parser: Parser, start: number): NestedClosing => {
  return {
    close: () => {
      return takeOperator(parser, [')']);
    },
    closers: {
      operators: [')'],
      words: [],
    },
    opened: pipe(parser.lexer.source, String.slice(start, start + 2)),
    start,
  };
};

/**
 * How the nested substitution that started at `start` closes: bash 5.3's `${ …; }` at a `}`, `$(…)` and `<(…)` at a
 * `)`.
 */
const nestedClosing = (parser: Parser, end: Exclude<NestedEnd, 'text'>, start: number) => {
  return Match.value(end).pipe(
    Match.when('brace', () => {
      return braceClosing(parser, start);
    }),
    Match.when('parenthesis', () => {
      return parenthesisClosing(parser, start);
    }),
    Match.exhaustive,
  );
};

/**
 * The script nested at the lexer's cursor: the inside of `$(…)` or `<(…)` up to its closing parenthesis, or of bash
 * 5.3's `${ …; }` and `${| …; }` up to its closing brace, which it consumes, or a whole text, such as the inside of a
 * backtick pair; one that never closes is reported at its opener, `opened`.
 */
const parseNested: NestedParser = (lexer, end, opened) => {
  const parser = makeParser(lexer, GRAMMAR);

  return Match.value(end).pipe(
    Match.when('text', () => {
      return parseScript(parser, NO_CLOSERS);
    }),
    Match.whenOr('brace', 'parenthesis', (nested) => {
      return closedScript(parser, nestedClosing(parser, nested, opened));
    }),
    Match.exhaustive,
  );
};

/**
 * Reads a whole text with a fresh lexer and parser, collecting failures.
 */
const parseText = (source: string, options: ParseOptions, failures: MutableRef.MutableRef<readonly SyntaxFailure[]>) => {
  const lexer = makeLexer(
    {
      backticks: options.backticks,
      callerOffset: Function.identity,
      parseNested,
      source,
    },
    failures,
  );

  const parser = makeParser(lexer, GRAMMAR);

  return parseScript(parser, NO_CLOSERS);
};

/**
 * What the parser reads of an error thrown while it ran: its name and message.
 */
const ThrownErrorSchema = Schema.Struct({
  message: Schema.String,
  name: Schema.String,
});

/**
 * The name and message of an error thrown while the parser ran, when it is an `Error`.
 */
const decodeThrownError = Schema.decodeUnknownOption(ThrownErrorSchema);

/**
 * Why a parse stopped on a thrown error: a `RangeError`, which is the call stack overflowing on a text nested too
 * deeply, or any other error, named with its message.
 */
const stopMessage = (thrown: Option.Option<typeof ThrownErrorSchema.Type>) => {
  return Option.match(thrown, {
    onNone: Function.constant('The parser stopped on a value thrown while it ran.'),
    onSome: ({ message, name }) => {
      return Match.value(name).pipe(
        Match.when('RangeError', Function.constant('The command is nested too deeply to parse.')),
        Match.orElse(() => {
          return `The parser stopped on ${name}: ${message}`;
        }),
      );
    },
  });
};

/**
 * The result of a text whose parse stopped on a thrown error: the script is lost, the raw text and why are kept.
 */
const stopped = (source: string, message: string) => {
  return Partial.make({
    failures: [
      SyntaxFailure.make({
        message,
        span: emptySpanAt(0),
      }),
    ],
    script: Script.make({
      span: emptySpanAt(0),
      statements: [],
    }),
    source,
  });
};

/**
 * Parses shell text into its syntax tree. Text the parser cannot read completely, such as an unterminated quote or an
 * `if` without `fi`, gives a `Partial` result with what it recovered and the raw text. Parsing never throws: a text nested
 * too deeply for the call stack, or any error thrown while the parser runs, gives a `Partial` result that names it.
 */
export const parse = (source: string, options: ParseOptions = SHELL_OPTIONS): ParseResult => {
  const failures = MutableRef.make<readonly SyntaxFailure[]>([]);

  const parsed = Result.try(() => {
    return parseText(source, options, failures);
  });

  return Result.match(parsed, {
    onFailure: (thrown) => {
      return stopped(source, stopMessage(decodeThrownError(thrown)));
    },
    onSuccess: (script): ParseResult => {
      const collected = MutableRef.get(failures);

      if (Array.isReadonlyArrayNonEmpty(collected)) {
        return Partial.make({
          failures: collected,
          script,
          source,
        });
      }

      return Parsed.make({
        script,
        source,
      });
    },
  });
};
