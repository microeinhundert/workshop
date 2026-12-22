import { Array, Function, Number, Option, pipe, Result, String, Tuple } from 'effect';

import { ProfileUnreadable } from '#src/features/profile/model/profile-failures.ts';

/**
 * How the name of the column of a pass of the GPU begins; `GPU/Unaccounted` is what the engine names no pass for.
 */
const PASS_COLUMN = 'GPU/';

/**
 * How the last line of a profile the engine closed begins; the line before it is the header of every column.
 */
const CLOSING_LINE = '[HasHeaderRowAtEnd],1';

/**
 * A frame of a profile: the events marked in it, its frame time, the GPU's total and the time of each pass, in the
 * profile's order of the passes, in milliseconds.
 */
export interface ProfiledFrame {
  readonly events: string;
  readonly frameMs: number;
  readonly gpuMs: number;
  readonly passesMs: readonly number[];
}

/**
 * A profile: the names of its passes and its frames, in their order.
 */
export interface CsvProfile {
  readonly frames: readonly ProfiledFrame[];
  readonly passes: readonly string[];
}

/**
 * Where a profile's columns are.
 */
interface Columns {
  readonly frame: Option.Option<number>;
  readonly gpu: Option.Option<number>;
  readonly passes: readonly (readonly [name: string, index: number])[];
}

/**
 * The columns of a header, by their names.
 */
const columnsOf = (header: string): Columns => {
  const names = String.split(header, ',');

  /**
   * Where the column of a name is, none where there is none.
   */
  const indexOf = (name: string) => {
    return Array.findFirstIndex(names, (column) => {
      return column === name;
    });
  };

  const passes = Array.filterMap(names, (name, index) => {
    if (!String.startsWith(name, PASS_COLUMN)) {
      return Result.failVoid;
    }

    return Result.succeed(Tuple.make(String.slice(name, PASS_COLUMN.length), index));
  });

  return {
    frame: indexOf('FrameTime'),
    gpu: indexOf('GPUTime'),
    passes,
  };
};

/**
 * The number in a cell of a line, 0 where the line ends before it: a line has no cell for a pass that first ran after
 * its frame.
 */
const numberAt = (cells: readonly string[], index: number) => {
  return pipe(Array.get(cells, index), Option.flatMap(Number.parse), Option.getOrElse(Function.constant(0)));
};

/**
 * The frame of a line.
 */
const frameOf = (columns: Columns) => {
  return (line: string): ProfiledFrame => {
    const cells = String.split(line, ',');

    /**
     * The number in a column the header may lack.
     */
    const timeIn = (column: Option.Option<number>) => {
      return Option.match(column, {
        onNone: Function.constant(0),
        onSome: (index) => {
          return numberAt(cells, index);
        },
      });
    };

    return {
      events: Array.headNonEmpty(cells),
      frameMs: timeIn(columns.frame),
      gpuMs: timeIn(columns.gpu),
      passesMs: Array.map(columns.passes, ([, index]) => {
        return numberAt(cells, index);
      }),
    };
  };
};

/**
 * The profile in the text of a CSV file the engine wrote with `-csvGpuStats`, the file named for a message. A column is
 * added as its pass first runs, so only the header the engine writes at the end, before the line of metadata it closes
 * the file with, names every one; the first line lacks those that came later. Fails with `ProfileUnreadable` where the
 * file ends without them, as a run that quit or crashed before the profile closed leaves it, and where no column is a
 * pass of the GPU.
 */
export const requireCsvProfile = (file: string, text: string): Result.Result<CsvProfile, ProfileUnreadable> => {
  const lines = Array.filter(String.split(text, /\r?\n/u), String.isNonEmpty);
  const closing = Option.filter(Array.last(lines), String.startsWith(CLOSING_LINE));
  const header = Array.get(lines, lines.length - 2);

  if (Option.isNone(closing) || Option.isNone(header)) {
    return Result.fail(
      ProfileUnreadable.make({
        message: `${file} ends without the header of all its columns, which the engine writes as it closes a profile: the run ended before that, by a crash or before the frames it was to profile were over, and its last frames are lost. Profile again, and let the run end only once its log says "Capture Ended".`,
      }),
    );
  }

  const columns = columnsOf(header.value);

  if (Array.isReadonlyArrayEmpty(columns.passes)) {
    return Result.fail(
      ProfileUnreadable.make({
        message: `${file} has no column of a GPU pass (GPU/…): record the profile with -csvGpuStats.`,
      }),
    );
  }

  return Result.succeed({
    frames: pipe(lines, Array.drop(1), Array.dropRight(2), Array.map(frameOf(columns))),
    passes: Array.map(columns.passes, Tuple.get(0)),
  });
};
