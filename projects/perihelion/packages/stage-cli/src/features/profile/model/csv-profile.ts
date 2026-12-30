import { Array, Option, pipe, Result, Schema, SchemaTransformation, String } from 'effect';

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
 * How long a frame of a profile took, in milliseconds, and the events marked in it.
 */
export interface FrameTime {
  readonly events: string;
  readonly frameMs: number;
}

/**
 * A frame of a profile with the GPU's total and the time of
 * each pass, in the profile's order of the passes, in milliseconds.
 */
export interface ProfiledFrame extends FrameTime {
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
 * A column of a profile: its name and where it is in a line.
 */
interface Column {
  readonly index: number;
  readonly name: string;
}

/**
 * The columns of a profile that are read.
 */
interface Columns {
  readonly frame: Column;
  readonly gpu: Column;
  readonly passes: readonly Column[];
}

/**
 * The cells of a line, split at each comma: the engine quotes none (`FCsvWriterHelper`, `CsvProfiler.cpp`). It writes a
 * comma or a semicolon in an event as a full stop, and a quote as it is, and takes every other character than letters,
 * digits and ` /_-[]()#.:` out of a column's name (`csv.StatNameValidation`, 2 by default), so a reader of quoted CSV
 * (RFC 4180, as `effect/encoding/Csv`) would read an event that begins with a quote wrongly, with every cell after it.
 * Only the closing line quotes a value, the command line's, and no value of it is read.
 */
const cellsOf = (line: string) => {
  return String.split(line, ',');
};

/**
 * The columns a header names.
 */
const columnsOf = (header: string) => {
  return Array.map(cellsOf(header), (name, index): Column => {
    return {
      index,
      name,
    };
  });
};

/**
 * The column of a name, or that there is none.
 */
const requireColumn = (columns: readonly Column[], name: string) => {
  return Result.fromOption(
    Array.findFirst(columns, (column) => {
      return column.name === name;
    }),
    () => {
      return `has no column ${name}`;
    },
  );
};

/**
 * The column of the time of a frame.
 */
const requireFrameColumn = (columns: readonly Column[]) => {
  return requireColumn(columns, 'FrameTime');
};

/**
 * The columns of a header, or what it lacks: the two totals are in every
 * profile, and the passes where the run was started with `-csvGpuStats`.
 */
const requireColumns = (header: string): Result.Result<Columns, string> => {
  const columns = columnsOf(header);

  const passes = Array.filter(columns, ({ name }) => {
    return pipe(name, String.startsWith(PASS_COLUMN));
  });

  if (Array.isReadonlyArrayEmpty(passes)) {
    return Result.fail(`has no column of a GPU pass (${PASS_COLUMN}…)`);
  }

  return Result.all({
    frame: requireFrameColumn(columns),
    gpu: requireColumn(columns, 'GPUTime'),
    passes: Result.succeed(passes),
  });
};

/**
 * Reads a time as the engine writes one, a whole number or a decimal fraction (`WriteValue`, `CsvProfiler.cpp`), none
 * for any other text: `nan`, `inf`, a negative number, and what a reader of numbers would take besides, such as `0x10`.
 */
const decodeTime = Schema.decodeOption(Schema.String.check(Schema.isPattern(/^\d+(?:\.\d+)?$/u)).pipe(Schema.decodeTo(Schema.Finite, SchemaTransformation.numberFromString)));

/**
 * The time in a column of a line, 0 where the line ends before it: a line has no cell for a pass that first ran after
 * its frame. A cell that is no time, such as the `nan` or `inf` the engine prints for a time that is none, is
 * no 0 either: the profile is not to be read then, or every median it goes into would be too low, without a word.
 */
const requireTime = (cells: readonly string[], line: number) => {
  return ({ index, name }: Column): Result.Result<number, string> => {
    return Option.match(Array.get(cells, index), {
      onNone: () => {
        return Result.succeed(0);
      },
      onSome: (cell) => {
        return Result.fromOption(decodeTime(cell), () => {
          return `holds "${cell}" for ${name} in line ${line}, where the engine writes a time`;
        });
      },
    });
  };
};

/**
 * The frame of a line, given how many frames are before it; the first frame's line comes after the first header.
 */
const requireFrame = ({ frame, gpu, passes }: Columns) => {
  return (text: string, before: number): Result.Result<ProfiledFrame, string> => {
    const cells = cellsOf(text);
    const timeIn = requireTime(cells, before + 2);

    return Result.all({
      events: Result.succeed(Array.headNonEmpty(cells)),
      frameMs: timeIn(frame),
      gpuMs: timeIn(gpu),
      passesMs: Result.all(Array.map(passes, timeIn)),
    });
  };
};

/**
 * The failure of a profile's file that is not to be read, for a reason, with what to do.
 */
const unreadable = (file: string, remedy: string) => {
  return (reason: string) => {
    return ProfileUnreadable.make({
      message: `${file} ${reason}: ${remedy}.`,
    });
  };
};

/**
 * The lines of a profile: the header that names every column, and one for each frame.
 */
interface ProfileLines {
  readonly frames: readonly string[];
  readonly header: string;
}

/**
 * The lines in the text of a CSV file the engine wrote, the file named for a message. A column is
 * added as its pass first runs, so only the header the engine writes at the end, before the line of metadata it closes
 * the file with, names every one; the first line lacks those that came later. Fails with `ProfileUnreadable` where the
 * file ends without them, as a run that quit or crashed before the profile closed leaves it.
 */
const requireLines = (file: string, text: string): Result.Result<ProfileLines, ProfileUnreadable> => {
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

  return Result.succeed({
    frames: pipe(lines, Array.drop(1), Array.dropRight(2)),
    header: header.value,
  });
};

/**
 * The time of each frame of a profile, which the engine writes whatever switches it ran with. Fails
 * with `ProfileUnreadable` as {@link requireCsvProfile} does, but for the columns of the GPU.
 */
export const requireFrameTimes = (file: string, text: string): Result.Result<readonly FrameTime[], ProfileUnreadable> => {
  return Result.gen(function* () {
    const { frames, header } = yield* requireLines(file, text);
    const column = yield* Result.mapError(requireFrameColumn(columnsOf(header)), unreadable(file, 'profile again'));

    return yield* pipe(
      frames,
      Array.map((line, before) => {
        const cells = cellsOf(line);

        return Result.all({
          events: Result.succeed(Array.headNonEmpty(cells)),
          frameMs: requireTime(cells, before + 2)(column),
        });
      }),
      Result.all,
      Result.mapError(unreadable(file, 'profile again')),
    );
  });
};

/**
 * The profile in the text of a CSV file the engine wrote with `-csvGpuStats`, the file named for
 * a message. Fails with `ProfileUnreadable` where the file is not whole ({@link requireLines}),
 * where it has no column of a pass of the GPU or of a total, and where a time in it is no number.
 */
export const requireCsvProfile = (file: string, text: string): Result.Result<CsvProfile, ProfileUnreadable> => {
  return Result.gen(function* () {
    const lines = yield* requireLines(file, text);
    const columns = yield* Result.mapError(requireColumns(lines.header), unreadable(file, 'record the profile with -csvGpuStats'));
    const frames = yield* pipe(lines.frames, Array.map(requireFrame(columns)), Result.all, Result.mapError(unreadable(file, 'profile again')));

    return {
      frames,
      passes: Array.map(columns.passes, ({ name }) => {
        return pipe(name, String.slice(PASS_COLUMN.length));
      }),
    };
  });
};
