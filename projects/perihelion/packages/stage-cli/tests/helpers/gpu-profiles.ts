import { Array } from 'effect';

/**
 * The columns a profile has from its first frame on, as the engine names them, beside one a reader leaves alone.
 */
const FIRST_COLUMNS = ['EVENTS', 'Exclusive/GameThread/Input', 'FrameTime', 'GPUTime', 'GPU/MegaLights', 'GPU/Unaccounted'];

/**
 * The metadata the engine closes a profile with, in part.
 */
const METADATA = '[HasHeaderRowAtEnd],1,[EventTimestamps],1,[platform],Mac,[commandline]," Perihelion.uproject -game -csvGpuStats"';

/**
 * A frame of a profile: the events marked in it, its frame time,
 * its GPU total and the times of its passes, in milliseconds.
 */
export interface ProfiledRow {
  readonly event?: string;
  readonly frame: number;
  readonly gpu: number;
  readonly passes: readonly number[];
}

/**
 * A line of cells.
 */
const lineOf = (cells: readonly string[]) => {
  return Array.join(cells, ',');
};

/**
 * The lines of the frames, each with as many cells as it has passes.
 */
const rowLines = (rows: readonly ProfiledRow[]) => {
  return Array.map(rows, ({ event = '', frame, gpu, passes }) => {
    return lineOf([event, '0.017', `${frame}`, `${gpu}`, ...Array.map(passes, String)]);
  });
};

/**
 * A CSV profile as the engine writes it with `-csvGpuStats`: a header of the columns the
 * first frame has, a line per frame, which grows by a column as a pass first runs
 * (`GPU/ShadowDepths` here), and at the end the header of every column and the metadata.
 */
export const profileText = (rows: readonly ProfiledRow[]) => {
  return Array.join([lineOf(FIRST_COLUMNS), ...rowLines(rows), lineOf([...FIRST_COLUMNS, 'GPU/ShadowDepths']), METADATA, ''], '\n');
};

/**
 * A CSV profile of a run that ended before the engine closed it: neither
 * the header of every column nor the metadata, and its last line cut.
 */
export const cutProfileText = (rows: readonly ProfiledRow[]) => {
  return Array.join([lineOf(FIRST_COLUMNS), ...rowLines(rows), ',0.0'], '\n');
};

/**
 * The mark `Perihelion.Alternate` leaves in the profile as it switches to a variant, after the variant's own command.
 */
export const switchTo = (variant: number) => {
  return `Cmd: r.MegaLights.Allowed ${variant}##1.5;PerihelionBench/Variant ${variant}##1.5`;
};

/**
 * A frame of the GPU total given, its frame time 5 ms over it and all
 * but 10 ms of it in the first pass, with an event where one is given.
 */
export const frameOf = (gpu: number, event = ''): ProfiledRow => {
  return {
    event,
    frame: gpu + 5,
    gpu,
    passes: [gpu - 10, 10],
  };
};

/**
 * What a report says of two rounds of such frames, whose GPU totals have the lowest and the highest median given.
 */
export const twoRoundsBetween = (lowest: number, highest: number) => {
  return {
    count: 2,
    frameMs: {
      highest: highest + 5,
      lowest: lowest + 5,
    },
    gpuMs: {
      highest,
      lowest,
    },
    passesMs: {
      MegaLights: {
        highest: highest - 10,
        lowest: lowest - 10,
      },
      ShadowDepths: {
        highest: 0,
        lowest: 0,
      },
      Unaccounted: {
        highest: 10,
        lowest: 10,
      },
    },
  };
};
