import { SHOW_LENGTH } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Duration, Option, Result } from 'effect';

import { ScoreUnplaced } from '#src/features/served-folder/model/served-folder-failures.ts';

/**
 * A Score a run of the game plays from its first frame on, with the
 * Track it is for and that one's music, by the IDs of their files.
 */
export interface ScorePlacement {
  readonly music: string;
  readonly score: string;
  readonly track: string;
}

/**
 * What a command line gives of a Score to play: the folder that is served and
 * the Score's name in it, each where given, and the second to start at.
 */
interface ScoreFlags {
  readonly folder: Option.Option<string>;
  readonly score: Option.Option<string>;
  readonly time: Option.Option<number>;
}

/**
 * A Score of a folder, by its name there.
 */
interface NamedScore {
  readonly folder: string;
  readonly name: string;
}

/**
 * The Score the flags name, none where they name none. Fails with `ScoreUnplaced` where one of the folder and the name
 * comes without the other, and where the run starts past the end of the built-in Show without a Score that is longer.
 */
export const requireNamedScore = ({ folder, score, time }: ScoreFlags): Result.Result<Option.Option<NamedScore>, ScoreUnplaced> => {
  if (Option.isSome(folder) && Option.isSome(score)) {
    return Result.succeedSome({
      folder: folder.value,
      name: score.value,
    });
  }

  if (Option.isSome(folder) || Option.isSome(score)) {
    return Result.fail(
      ScoreUnplaced.make({
        message: 'A capture of a Score needs both --serve, the folder it lies in, and --score, its name there.',
      }),
    );
  }

  const length = Duration.toSeconds(SHOW_LENGTH);

  if (Option.isSome(time) && time.value > length) {
    return Result.fail(
      ScoreUnplaced.make({
        message: `The built-in Show has ${length} seconds, and --time asks for ${time.value}: give the --score of a longer one.`,
      }),
    );
  }

  return Result.succeedNone;
};

/**
 * The switches that have the stage load a Track with its music and a Score before its
 * first frame (`-PerihelionTrack=`, `-PerihelionMusic=`, `-PerihelionScore=`).
 */
export const scoreSwitches = ({ music, score, track }: ScorePlacement): readonly string[] => {
  return [`-PerihelionTrack=${track}`, `-PerihelionMusic=${music}`, `-PerihelionScore=${score}`];
};
