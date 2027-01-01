import { Argument, Command } from 'effect/cli';

import { measureSync } from '#src/features/sync/lib/measure-sync.ts';
import { writeClickTrack } from '#src/features/sync/lib/write-click-track.ts';

/**
 * `sync track`: writes the Track a recording to measure is made with.
 */
const syncTrackCommand = Command.make(
  'track',
  {
    folder: Argument.Directory('folder', {
      mustExist: false,
    }).pipe(Argument.withDescription('The folder to write tracks/clicks/sound.wav into, made where there is none. A relative path starts at the folder of the stage')),
  },
  ({ folder }) => {
    return writeClickTrack(folder);
  },
).pipe(Command.withDescription("Write a Track of six minutes with a click on every beat of the built-in Show, for the --serve of game: the Show's hits fall on its clicks"));

/**
 * `sync measure`: how far light and sound lie apart in a recording.
 */
const syncMeasureCommand = Command.make(
  'measure',
  {
    recording: Argument.File('recording', {
      mustExist: true,
    }).pipe(Argument.withDescription("A film or a recording of the screen with its sound, of the built-in Show over the click track, from at least three seconds before the Show's start to the Track's end")),
  },
  ({ recording }) => {
    return measureSync(recording);
  },
).pipe(
  Command.withDescription(
    'Print, as JSON in milliseconds, how long after its click the light of each strobe hit comes, before it where negative: the mean, the spread and the extremes in each round of the Show, from 45 s and last from 315 s, and whether the first and the last stay within 40 ms and within 10 ms of each other. It takes ffmpeg',
  ),
);

/**
 * `sync`: how far the stage's light and sound lie apart as a person gets them.
 */
export const syncCommand = Command.make('sync').pipe(Command.withDescription("Measure how far the stage's light and sound lie apart in a recording of its loudspeakers and its screen"), Command.withSubcommands([syncTrackCommand, syncMeasureCommand]));
