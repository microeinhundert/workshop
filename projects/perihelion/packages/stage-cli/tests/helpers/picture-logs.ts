import { Array, pipe } from 'effect';

/**
 * A run of a stage that draws ten pictures a second, all in seconds.
 */
interface PictureRun {
  /**
   * How far the light goes ahead of the sound.
   */
  readonly ahead: number;
  /**
   * How many pictures there are.
   */
  readonly count: number;
  /**
   * The number of the first picture, 1 where it is left out.
   */
  readonly first?: number;
  /**
   * The moment of the show the first picture shows.
   */
  readonly from: number;
  /**
   * When the first picture is settled, by the machine's clock.
   */
  readonly startsAt: number;
  /**
   * What a picture takes from the desk until it is done, by the moment it shows.
   */
  readonly takes: (shown: number) => number;
}

/**
 * What the engine puts before each line of its log.
 */
const HEAD = '[2027.01.01-14.56.06:256][201]LogPerihelionPictures: Verbose: ';

/**
 * The log of a stage that wrote the pictures of a run.
 */
export const pictureLog = ({ ahead, count, first = 1, from, startsAt, takes }: PictureRun) => {
  return pipe(
    Array.range(0, count - 1),
    Array.flatMap((index) => {
      const shown = from + index / 10;
      const settledAt = startsAt + index / 10;

      return [`${HEAD}Picture ${first + index} shows ${shown} s and hears ${shown - ahead} s at ${settledAt} s.`, `${HEAD}Picture ${first + index} is done at ${settledAt + takes(shown)} s.`];
    }),
    Array.join('\n'),
  );
};
