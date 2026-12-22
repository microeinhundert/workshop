import { Array, Number, Order, Result, Schema } from 'effect';

import { ImagesUnlike } from '#src/features/comparison/model/comparison-failures.ts';

/**
 * The bytes of a pixel: red, green and blue.
 */
export const CHANNELS = 3;

/**
 * An image decoded to its pixels, each as its red, green and blue bytes, row by row from the top left.
 */
export interface RawImage {
  readonly height: number;
  readonly pixels: Uint8Array;
  readonly width: number;
}

/**
 * An image to compare: its file and its pixels.
 */
export interface ReadImage {
  readonly file: string;
  readonly image: RawImage;
}

/**
 * Two decoded images of one size, each pixel as its red, green and blue bytes, row by row from the top left.
 */
interface ImagePair {
  readonly first: Uint8Array;
  readonly height: number;
  readonly second: Uint8Array;
  readonly width: number;
}

/**
 * How finely two images are measured.
 */
export interface DifferenceMeasure {
  /**
   * How many columns and rows of regions each is measured in, beside the whole.
   */
  readonly grid: number;

  /**
   * The difference of a channel, in 255ths, a pixel must pass to count as changed.
   */
  readonly threshold: number;
}

/**
 * A region of the grid by its row and column, counted from 0 at the top left.
 */
interface Cell {
  readonly column: number;
  readonly row: number;
}

/**
 * How two images differ over a part of them: the mean difference of every channel of its pixels, in 255ths, and the
 * share of its pixels whose largest channel difference passes the threshold, 0 to 1.
 */
interface Difference {
  readonly mean: number;
  readonly over: number;
}

/**
 * How two images differ in one region of the grid, counted from 1 at the top left: the mean difference of every
 * channel in 255ths, and the share of its pixels over the threshold.
 */
const RegionDifference = Schema.Struct({
  column: Schema.Int,
  mean: Schema.Finite,
  over: Schema.Finite,
  row: Schema.Int,
});

/**
 * How two images differ in one region of the grid.
 */
type RegionDifference = typeof RegionDifference.Type;

/**
 * How two images differ, as a whole and region by region, with their size and the measure: what `compare images`
 * prints.
 */
export const ImageDifference = Schema.Struct({
  grid: Schema.Int,
  height: Schema.Int,
  mean: Schema.Finite,
  over: Schema.Finite,
  regions: Schema.Array(RegionDifference),
  threshold: Schema.Int,
  width: Schema.Int,
});

/**
 * How two images differ, as a whole and region by region.
 */
export type ImageDifference = typeof ImageDifference.Type;

/**
 * The sums a region's difference is taken from: of every channel's difference, of the pixels over the threshold, and
 * of the pixels.
 */
interface RegionSums {
  readonly changed: number;
  readonly column: number;
  readonly pixels: number;
  readonly row: number;
  readonly total: number;
}

/**
 * Where the n-th of `grid` parts of a length starts: the parts differ by one at most, and together hold the length.
 */
export const partStart = (length: number, grid: number, part: number) => {
  return Math.floor((part * length) / grid);
};

/**
 * The indices from the start of the n-th of `grid` parts of a length to the start of the next.
 */
const partIndices = (length: number, grid: number, part: number) => {
  return Array.makeBy(partStart(length, grid, part + 1) - partStart(length, grid, part), (offset) => {
    return partStart(length, grid, part) + offset;
  });
};

/**
 * The differences of a pixel's three channels.
 */
const channelDifferences = (pair: ImagePair, pixel: number) => {
  return Array.makeBy(CHANNELS, (channel) => {
    const byte = pixel * CHANNELS + channel;

    return Math.abs((pair.first[byte] ?? 0) - (pair.second[byte] ?? 0));
  });
};

/**
 * The sums of one region of the grid.
 */
const regionSums = (pair: ImagePair, { grid, threshold }: DifferenceMeasure, { column, row }: Cell): RegionSums => {
  const columns = partIndices(pair.width, grid, column);

  const pixels = Array.flatMap(partIndices(pair.height, grid, row), (y) => {
    return Array.map(columns, (x) => {
      return channelDifferences(pair, y * pair.width + x);
    });
  });

  return {
    changed: Array.length(
      Array.filter(pixels, (differences) => {
        return Array.max(differences, Order.Number) > threshold;
      }),
    ),
    column: column + 1,
    pixels: Array.length(pixels),
    row: row + 1,
    total: Number.sumAll(Array.flatten(pixels)),
  };
};

/**
 * The difference of a part from its sums: none where it holds no pixel.
 */
const differenceOf = ({ changed, pixels, total }: Pick<RegionSums, 'changed' | 'pixels' | 'total'>): Difference => {
  if (pixels === 0) {
    return {
      mean: 0,
      over: 0,
    };
  }

  return {
    mean: total / (pixels * CHANNELS),
    over: changed / pixels,
  };
};

/**
 * The sum of one of the regions' sums.
 */
const summed = (sums: readonly RegionSums[], key: 'changed' | 'pixels' | 'total') => {
  return Number.sumAll(
    Array.map(sums, (sum) => {
      return sum[key];
    }),
  );
};

/**
 * How two images of one size differ, as a whole and in each region of a grid, row by row from the top left: the mean
 * difference of every channel in 255ths, and the share of pixels whose largest channel difference is above the
 * threshold.
 */
export const imageDifference = (pair: ImagePair, measure: DifferenceMeasure): ImageDifference => {
  const sums = Array.flatMap(Array.range(0, measure.grid - 1), (row) => {
    return Array.map(Array.range(0, measure.grid - 1), (column) => {
      return regionSums(pair, measure, {
        column,
        row,
      });
    });
  });

  return {
    ...measure,
    ...differenceOf({
      changed: summed(sums, 'changed'),
      pixels: summed(sums, 'pixels'),
      total: summed(sums, 'total'),
    }),
    height: pair.height,
    regions: Array.map(sums, (region): RegionDifference => {
      return {
        ...differenceOf(region),
        column: region.column,
        row: region.row,
      };
    }),
    width: pair.width,
  };
};

/**
 * A size in words: `1920 × 1080`.
 */
const sizeOf = ({ height, width }: RawImage) => {
  return `${width} × ${height}`;
};

/**
 * Two images as a pair to measure, once they are of one size. Fails with `ImagesUnlike`, naming both files and their
 * sizes, where they are not, since no pixel of one then stands for a pixel of the other.
 */
export const requireImagePair = (first: ReadImage, second: ReadImage): Result.Result<ImagePair, ImagesUnlike> => {
  if (first.image.width !== second.image.width || first.image.height !== second.image.height) {
    return Result.fail(
      ImagesUnlike.make({
        message: `${first.file} is ${sizeOf(first.image)} and ${second.file} is ${sizeOf(second.image)}: only images of one size are compared, so capture both at one --resolution.`,
      }),
    );
  }

  return Result.succeed({
    first: first.image.pixels,
    height: first.image.height,
    second: second.image.pixels,
    width: first.image.width,
  });
};
