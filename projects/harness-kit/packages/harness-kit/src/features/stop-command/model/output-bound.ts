import { Array, Function, Match, Option, pipe, Record, String } from 'effect';

/**
 * How a check's output is shortened for the agent.
 */
export interface OutputBounds {
  /**
   * With `'tsc'`, a TypeScript diagnostic (`file(line,col): message`) is listed once per message.
   */
  readonly dedupe: 'none' | 'tsc';
  /**
   * The most characters of each line.
   */
  readonly maxLineChars: number;
  /**
   * The most lines.
   */
  readonly maxLines: number;
}

/**
 * A check's output as the agent reads it.
 */
export interface BoundedOutput {
  /**
   * The kept lines.
   */
  readonly lines: readonly string[];
  /**
   * Whether anything was dropped or cut.
   */
  readonly shortened: boolean;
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
 * A line to show, with how many more locations of its diagnostic it stands for.
 */
interface ShownLine {
  readonly line: string;
  readonly repeats: Option.Option<number>;
}

/**
 * The lines with each TypeScript diagnostic listed once per message, the first with how many more locations share it.
 */
const dedupeTsc = (lines: readonly string[]): readonly ShownLine[] => {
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
      repeats: Record.get(state.repeats, `${index}`),
    };
  });
};

/**
 * Every line as it is, standing for itself only.
 */
const keepAll = (lines: readonly string[]): readonly ShownLine[] => {
  return Array.map(lines, (line) => {
    return {
      line,
      repeats: Option.none(),
    };
  });
};

/**
 * A line cut at the given length, saying how much was cut, then marked with the further locations it stands for.
 */
const shownText = (maxLineChars: number) => {
  return (shown: ShownLine) => {
    const cut = shown.line.length <= maxLineChars ? shown.line : `${pipe(shown.line, String.slice(0, maxLineChars))}... [${shown.line.length - maxLineChars} more characters cut]`;

    return Option.match(shown.repeats, {
      onNone: Function.constant(cut),
      onSome: (count) => {
        return `${cut} [+${count} more locations, same message]`;
      },
    });
  };
};

/**
 * Whether two lists of lines are the same.
 */
const sameLines = Array.makeEquivalence(String.Equivalence);

/**
 * At most the given number of lines, the last saying how many further lines are hidden.
 */
const capLines = (lines: readonly string[], maxLines: number) => {
  if (lines.length <= maxLines) {
    return lines;
  }

  const kept = Array.take(lines, maxLines - 1);

  return Array.append(kept, `(${lines.length - kept.length} further lines hidden)`);
};

/**
 * A check's output shortened for the agent: TypeScript diagnostics listed once per message when the bounds ask for it
 * (the first marked `[+N more locations, same message]`, the repeats dropped with their indented continuation lines,
 * also behind a task prefix such as turbo's), every line cut at `maxLineChars` (`... [N more characters cut]`), and at
 * most `maxLines` lines, the last `(N further lines hidden)`. Other lines, such as ESLint's, are kept as they are.
 */
export const boundOutput = (text: string, bounds: OutputBounds): BoundedOutput => {
  const lines = pipe(text, String.trimEnd, String.split('\n'));

  const shown = Match.value(bounds.dedupe).pipe(
    Match.when('tsc', () => {
      return dedupeTsc(lines);
    }),
    Match.when('none', () => {
      return keepAll(lines);
    }),
    Match.exhaustive,
  );

  const bounded = capLines(Array.map(shown, shownText(bounds.maxLineChars)), bounds.maxLines);

  return {
    lines: bounded,
    shortened: !sameLines(bounded, lines),
  };
};
