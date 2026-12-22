import { Array, Function, Match, MutableList, Option, pipe, Result, String } from 'effect';

import { type BacktickReading, makeLexer, type NestedEnd, type NestedParser, reportFailure } from '#src/features/lexer/model/lexer.ts';
import { parseCommand } from '#src/features/parser/model/command-parser.ts';
import { type Closers, type Grammar, makeParser, NO_CLOSERS, type Parser, takeOperator, takeReserved } from '#src/features/parser/model/parser.ts';
import { parseScript } from '#src/features/parser/model/script-parser.ts';
import { Parsed, type ParseResult, type ParseStop, Partial, SyntaxFailure } from '#src/features/syntax/model/parse-result.ts';
import { emptySpanAt } from '#src/features/syntax/model/span.ts';
import { Script } from '#src/features/syntax/model/syntax-tree.ts';
import { parseStop, parseStopMessage } from '#src/features/syntax/model/thrown-error.ts';
import { type Meter, unboundedMeter } from '#src/features/syntax/model/work-meter.ts';

/**
 * How to parse a text: whether a backtick starts a command substitution, as a shell reads it, or is plain text, which
 * keeps backticked prose in a commit message inert.
 */
export interface ParseOptions {
  readonly backticks: BacktickReading;
  /**
   * What the reading the parse belongs to may still cost; without one the parse goes on whatever it costs.
   */
  readonly meter?: Meter;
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
    reportFailure(parser.lexer, `The ${opened} that starts here is never closed.`, start);
  }

  return script;
};

/**
 * How a nested substitution closes: the tokens that end its script, and how and where it opened.
 */
interface NestedClosing {
  /**
   * Takes the closing token and tells whether it found it.
   */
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
const parseText = (source: string, { backticks, meter = unboundedMeter() }: ParseOptions, failures: MutableList.MutableList<SyntaxFailure>) => {
  const lexer = makeLexer(
    {
      backticks,
      callerOffset: Function.identity,
      meter,
      parseNested,
      source,
    },
    failures,
  );

  const parser = makeParser(lexer, GRAMMAR);

  return parseScript(parser, NO_CLOSERS);
};

/**
 * The result of a text whose parse stopped on a thrown error: the script is lost, the raw text and why are kept.
 */
const stopped = (source: string, stop: ParseStop) => {
  return Partial.make({
    failures: [
      SyntaxFailure.make({
        message: parseStopMessage(stop),
        span: emptySpanAt(0),
      }),
    ],
    script: Script.make({
      span: emptySpanAt(0),
      statements: [],
    }),
    source,
    stop: Option.some(stop),
  });
};

/**
 * Parses shell text into its syntax tree. Text the parser cannot read completely, such as an unterminated quote or an
 * `if` without `fi`, gives a `Partial` result with what it recovered and the raw text. A text nested too deeply
 * for the call stack, or any error thrown while the parser runs, gives a `Partial` result that says so in its `stop`,
 * and that no caller may take for a text that runs nothing. It throws only where the stack ends before the stop can be
 * told, for a parse started with next to nothing left of it: that of a script deep in a walk, whose own caller catches
 * it as a limit of the walk. A parse that reaches a bound of its `meter` ends there, with what it read so far, and the
 * meter tells (`limitReached`).
 */
export const parse = (source: string, options: ParseOptions = SHELL_OPTIONS): ParseResult => {
  const failures = MutableList.make<SyntaxFailure>();

  const parsed = Result.try(() => {
    return parseText(source, options, failures);
  });

  return Result.match(parsed, {
    onFailure: (thrown) => {
      return stopped(source, parseStop(thrown));
    },
    onSuccess: (script): ParseResult => {
      const collected = MutableList.toArray(failures);

      if (Array.isReadonlyArrayNonEmpty(collected)) {
        return Partial.make({
          failures: collected,
          script,
          source,
          stop: Option.none(),
        });
      }

      return Parsed.make({
        script,
        source,
      });
    },
  });
};
