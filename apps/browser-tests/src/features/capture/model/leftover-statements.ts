import { Array, Function, Option, pipe, Result, String } from 'effect';
import { parseSync } from 'oxc-parser';

/**
 * A top-level statement the browser bundle keeps whose value nothing reads, with the module that wrote it: either a
 * side effect the page needs, or a call the bundler kept only because it cannot prove it free of side effects, a saving
 * once the callee is listed among the bundle's pure constructors or the statement goes.
 */
export interface LeftoverStatement {
  readonly module: string;
  readonly statement: string;
}

/**
 * An unminified chunk of the browser bundle: its file name, its code, and the module each line of its code starts in,
 * line by line (none for a line no module wrote).
 */
export interface ReadChunk {
  readonly code: string;
  readonly fileName: string;
  readonly lineModules: readonly Option.Option<string>[];
}

/**
 * How many characters of a statement's first line are shown.
 */
const SHOWN_LENGTH = 100;

/**
 * The file name a chunk's code is parsed under: the bundler emits JavaScript.
 */
const CHUNK_FILE = 'chunk.js';

/**
 * A statement as one line: its first line, cut to {@link SHOWN_LENGTH} characters, ending in ` …` when the statement
 * goes on.
 */
const shownLine = (code: string) => {
  const line = pipe(String.split(code, '\n'), Array.headNonEmpty);

  if (line === code && String.length(line) <= SHOWN_LENGTH) {
    return line;
  }

  return `${pipe(line, String.slice(0, SHOWN_LENGTH), String.trimEnd)} …`;
};

/**
 * The module a statement of a chunk starts in, by the line its start offset falls on; the chunk's file name for code no
 * module wrote.
 */
const moduleAt = ({ code, fileName, lineModules }: ReadChunk, start: number) => {
  const line = pipe(code, String.slice(0, start), String.split('\n'), Array.length) - 1;

  return pipe(Array.get(lineModules, line), Option.flatten, Option.getOrElse(Function.constant(fileName)));
};

/**
 * The top-level statements of an unminified chunk whose value nothing reads, its expression statements, each with the
 * module it starts in, in the order of the chunk. The bundler drops a declaration nothing reads, and keeps the calls of
 * its initializer it cannot prove free of side effects as expression statements of their own.
 */
export const leftoverStatements = (chunk: ReadChunk): readonly LeftoverStatement[] => {
  const { program } = parseSync(CHUNK_FILE, chunk.code);

  return Array.filterMap(program.body, (statement) => {
    if (statement.type !== 'ExpressionStatement') {
      return Result.failVoid;
    }

    const leftover: LeftoverStatement = {
      module: moduleAt(chunk, statement.start),
      statement: shownLine(pipe(chunk.code, String.slice(statement.start, statement.end))),
    };

    return Result.succeed(leftover);
  });
};
