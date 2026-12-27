import { Array, Function, Match, Option, pipe, Record, String } from 'effect';

import { type FoldLines, type LimitedOutput, limitOutput, type OutputLimits, showAll } from '#src/features/scoped-check/model/output-limit.ts';

/**
 * How a stop command's output is shortened for the agent.
 */
export interface OutputBounds extends OutputLimits {
  /**
   * With `'tsc'`, a TypeScript diagnostic (`file(line,col): message`) is listed once per message.
   */
  readonly dedupe: 'none' | 'tsc';
}

/**
 * A task prefix such as turbo writes before each line of a task (`web:lint: `).
 */
const TASK_PREFIX = /^[^\s:()]+(?::[^\s:()]+)+: /u;

/**
 * A TypeScript diagnostic, `file(line,col): message`, after any task prefix; its message is the last group.
 */
const TSC_DIAGNOSTIC = /^\S.*?\(\d+,\d+\): (.+)$/u;

/**
 * A line without its task prefix.
 */
const bodyOf = (line: string) => {
  return pipe(line, String.replace(TASK_PREFIX, ''));
};

/**
 * Whether a line continues the diagnostic above it: its body starts with whitespace.
 */
const isContinuation = (line: string) => {
  return /^\s+\S/u.test(bodyOf(line));
};

/**
 * The message of a TypeScript diagnostic line, if it is one.
 */
const tscMessage = (line: string) => {
  return pipe(bodyOf(line), String.match(TSC_DIAGNOSTIC), Option.flatMap(Array.get(1)));
};

/**
 * A count or an index by text.
 */
type Counts = { readonly [Key in string]: number };

/**
 * Lines being deduplicated: how many lines are kept so far, and whether the lines now read continue a dropped
 * diagnostic.
 */
interface Deduplication {
  readonly dropping: boolean;
  /**
   * The index of the first line of each message.
   */
  readonly first: Counts;
  readonly kept: number;
  /**
   * How many more locations each such line stands for.
   */
  readonly repeats: Counts;
}

/**
 * The deduplication with one more location counted for the line at the given index, dropping the lines that continue
 * it.
 */
const repeated = (state: Deduplication, index: number): Deduplication => {
  const key = `${index}`;

  return {
    dropping: true,
    first: state.first,
    kept: state.kept,
    repeats: Record.set(state.repeats, key, Option.getOrElse(Record.get(state.repeats, key), Function.constant(0)) + 1),
  };
};

/**
 * The deduplication one line further and the lines it keeps: a repeated diagnostic is counted on its first line and
 * dropped with the lines that continue it; every other line is kept.
 */
const dedupeLine = (state: Deduplication, line: string): readonly [Deduplication, readonly string[]] => {
  if (state.dropping && isContinuation(line)) {
    return [state, []];
  }

  const message = tscMessage(line);

  const firstIndex = Option.flatMap(message, (text) => {
    return Record.get(state.first, text);
  });

  if (Option.isSome(firstIndex)) {
    return [repeated(state, firstIndex.value), []];
  }

  return [
    {
      dropping: false,
      first: Option.match(message, {
        onNone: Function.constant(state.first),
        onSome: (text) => {
          return Record.set(state.first, text, state.kept);
        },
      }),
      kept: state.kept + 1,
      repeats: state.repeats,
    },
    [line],
  ];
};

/**
 * The lines with each TypeScript diagnostic listed once per message, the first with how many more locations share it.
 */
const dedupeTsc: FoldLines = (lines) => {
  const start: Deduplication = {
    dropping: false,
    first: {},
    kept: 0,
    repeats: {},
  };

  const [state, kept] = Array.mapAccum(lines, start, dedupeLine);

  return Array.map(Array.flatten(kept), (line, index) => {
    return {
      line,
      mark: Option.map(Record.get(state.repeats, `${index}`), (count) => {
        return `[+${count} more locations, same message]`;
      }),
    };
  });
};

/**
 * A stop command's output shortened for the agent (`limitOutput`): TypeScript diagnostics listed once per message when
 * the bounds ask for it (the first marked `[+N more locations, same message]`, the repeats dropped with their indented
 * continuation lines, also behind a task prefix such as turbo's). Other lines, such as ESLint's, are kept as they are.
 */
export const boundOutput = (text: string, bounds: OutputBounds): LimitedOutput => {
  const fold = Match.value(bounds.dedupe).pipe(Match.when('tsc', Function.constant(dedupeTsc)), Match.when('none', Function.constant(showAll)), Match.exhaustive);

  return limitOutput(text, fold, bounds);
};
