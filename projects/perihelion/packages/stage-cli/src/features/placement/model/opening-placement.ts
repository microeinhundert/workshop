import { ArtistName } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Array, Option, Result, Schema } from 'effect';

import { OpeningUnplaced } from '#src/features/placement/model/placement-failures.ts';

/**
 * A moment of the Opening a run of the game starts at: how many seconds since
 * it began, and whose name it shows, the Stage's own where none is given.
 */
export interface OpeningPlacement {
  readonly artist: Option.Option<string>;
  readonly seconds: number;
}

/**
 * What a command line gives of a moment of the Opening, each where
 * given, and the second of the Show it may ask for beside it.
 */
export interface OpeningFlags {
  readonly artist: Option.Option<string>;
  readonly opening: Option.Option<number>;
  readonly time: Option.Option<number>;
}

/**
 * An artist's name a command line of the engine can carry: the engine ends
 * a text at a quotation mark, and reads a dollar sign as one on the Mac.
 */
export const LaunchArtistName = ArtistName.check(
  Schema.isPattern(/^[^"$]*$/u, {
    expected: 'a name without " and $, which the engine’s command line cannot carry',
  }),
);

/**
 * The moment of the Opening the flags ask for, none where they ask for none. Fails with `OpeningUnplaced` where they
 * ask for a second of the Show too, or name an artist without the Opening, which the stage would pass over in silence.
 */
export const requireOpeningPlacement = ({ artist, opening, time }: OpeningFlags): Result.Result<Option.Option<OpeningPlacement>, OpeningUnplaced> => {
  if (Option.isNone(opening)) {
    if (Option.isSome(artist)) {
      return Result.fail(
        OpeningUnplaced.make({
          message: 'An --artist is whose name the Opening shows: give --opening, the second of it to start at, too.',
        }),
      );
    }

    return Result.succeedNone;
  }

  if (Option.isSome(time)) {
    return Result.fail(
      OpeningUnplaced.make({
        message: 'A run starts either in the Opening, at --opening, or in the Show, at --time: give one of the two.',
      }),
    );
  }

  return Result.succeedSome({
    artist,
    seconds: opening.value,
  });
};

/**
 * The switches that start a run in the Opening: the second of it and
 * whose name it shows (`-PerihelionOpening=`, `-PerihelionArtist=`).
 */
export const openingSwitches = ({ artist, seconds }: OpeningPlacement): readonly string[] => {
  const named = Option.map(artist, (name) => {
    return `-PerihelionArtist=${name}`;
  });

  return Array.prepend(Option.toArray(named), `-PerihelionOpening=${seconds}`);
};
