import { Array, Order, pipe, Predicate, Result, String } from 'effect';

import type { ComparisonManifest } from '#src/features/comparison/model/comparison-manifest.ts';

/**
 * The extension of a frame's file, after its shot's name.
 */
const FRAME_EXTENSION = '.png';

/**
 * The shots of the frames among a folder's files: the names of its PNGs without the extension, in order.
 */
const shotsOf = (files: readonly string[]) => {
  return pipe(
    files,
    Array.filterMap((file) => {
      if (!String.endsWith(file, FRAME_EXTENSION)) {
        return Result.failVoid;
      }

      return Result.succeed(String.slice(file, 0, -FRAME_EXTENSION.length));
    }),
    Array.sort(Order.String),
  );
};

/**
 * Pairs the reference frames with the Unreal captures by shot, from the files of their two folders: the shots both
 * have, and the reference frames that have no Unreal capture. An Unreal capture without a reference frame is left out,
 * since the folder holds captures of other kinds too.
 */
export const pairedShots = (reference: readonly string[], unreal: readonly string[]): ComparisonManifest => {
  const captured = shotsOf(unreal);
  const shots = shotsOf(reference);

  /**
   * Whether Unreal captured a shot too.
   */
  const isCaptured = (shot: string) => {
    return Array.contains(captured, shot);
  };

  return {
    paired: Array.filter(shots, isCaptured),
    unpaired: Array.filter(shots, Predicate.not(isCaptured)),
  };
};
