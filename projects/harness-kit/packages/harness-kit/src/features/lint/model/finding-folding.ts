import { Array, Function, HashMap, HashSet, Option, pipe, String } from 'effect';

import { FINDING_READERS, type FindingReader, type FindingReaderName, type PrintedLine } from '#src/features/lint/model/finding-readers.ts';
import { type FoldLines, showAll } from '#src/features/scoped-check/model/output-limit.ts';

/**
 * A task prefix, which a task runner writes before each line of a task (`web:lint: `). Its last part is never a number,
 * which is what tells it from the place a finding starts with (`include/shared.h:4:10: `).
 */
const TASK_PREFIX = /^[^\s:()]+(?::[^\s:()]+)*:(?!\d+: )[^\s:()]+: /u;

/**
 * A line of an output split into its task prefix and the rest.
 */
export const printedLine = (line: string): PrintedLine => {
  const task = pipe(line, String.match(TASK_PREFIX), Option.flatMap(Array.head), Option.getOrElse(Function.constant('')));

  return {
    body: pipe(line, String.slice(task.length)),
    task,
  };
};

/**
 * Lines being folded.
 */
interface Folding {
  /**
   * The tasks whose last finding is a repeat, so that the lines that continue
   * it are dropped too. The lines of several tasks may come in turns.
   */
  readonly dropping: HashSet.HashSet<string>;
  /**
   * The index among the kept lines of the first line of each finding.
   */
  readonly first: HashMap.HashMap<string, number>;
  /**
   * How many lines are kept so far.
   */
  readonly kept: number;
  /**
   * How many repeats each such line stands for.
   */
  readonly repeats: HashMap.HashMap<number, number>;
}

/**
 * The folding once a line of the given task repeats the finding whose first line has the given index.
 */
const repeated = (state: Folding, task: string, index: number): Folding => {
  return {
    dropping: HashSet.add(state.dropping, task),
    first: state.first,
    kept: state.kept,
    repeats: HashMap.modifyAt(state.repeats, index, (count) => {
      return Option.some(Option.getOrElse(count, Function.constant(0)) + 1);
    }),
  };
};

/**
 * The folding once a line of the given task is kept, which starts the finding of the given identity if it has one.
 */
const kept = (state: Folding, task: string, identity: Option.Option<string>): Folding => {
  return {
    dropping: HashSet.remove(state.dropping, task),
    first: Option.match(identity, {
      onNone: Function.constant(state.first),
      onSome: (text) => {
        return HashMap.set(state.first, text, state.kept);
      },
    }),
    kept: state.kept + 1,
    repeats: state.repeats,
  };
};

/**
 * The folding one line further and the lines it keeps: a repeated finding is counted on its first line and dropped
 * with the lines that continue it; every other line is kept.
 */
const foldLine = (reader: FindingReader) => {
  return (state: Folding, line: string): readonly [Folding, readonly string[]] => {
    const printed = printedLine(line);
    const { body, task } = printed;

    if (HashSet.has(state.dropping, task) && reader.continues(body)) {
      return [state, []];
    }

    const identity = reader.identity(printed);

    const firstIndex = Option.flatMap(identity, (text) => {
      return HashMap.get(state.first, text);
    });

    if (Option.isSome(firstIndex)) {
      return [repeated(state, task, firstIndex.value), []];
    }

    return [kept(state, task, identity), [line]];
  };
};

/**
 * Shows each finding a reader finds once, at its first place in the
 * output, marked as the reader marks one that stands for repeats.
 */
const foldRepeats = (reader: FindingReader): FoldLines => {
  return (lines) => {
    const start: Folding = {
      dropping: HashSet.empty(),
      first: HashMap.empty(),
      kept: 0,
      repeats: HashMap.empty(),
    };

    const [state, shown] = Array.mapAccum(lines, start, foldLine(reader));

    return Array.map(Array.flatten(shown), (line, index) => {
      return {
        line,
        mark: Option.flatMap(HashMap.get(state.repeats, index), reader.mark),
      };
    });
  };
};

/**
 * How the output of a linter with the given finding shape is folded:
 * each finding once, and every line as it is for a linter with none.
 */
export const foldFindings = (findings: Option.Option<FindingReaderName>): FoldLines => {
  return Option.match(findings, {
    onNone: Function.constant(showAll),
    onSome: (name) => {
      return foldRepeats(FINDING_READERS.get(name));
    },
  });
};
