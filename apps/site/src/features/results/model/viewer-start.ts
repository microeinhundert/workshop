import { Number, Option } from 'effect';

/**
 * The image an open viewer shows first among the images it has: the one it was opened at, or the last one once
 * deletions have shortened the list below it. A viewer with no images left stays closed.
 */
export const viewerStart = (opened: Option.Option<number>, count: number): Option.Option<number> => {
  if (count === 0) {
    return Option.none();
  }

  return Option.map(
    opened,
    Number.clamp({
      maximum: count - 1,
      minimum: 0,
    }),
  );
};
