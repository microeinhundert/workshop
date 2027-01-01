import { Argument, Command } from 'effect/cli';

import { measureSync } from '#src/features/sync/lib/measure-sync.ts';
import { recordSync } from '#src/features/sync/lib/record-sync.ts';
import { reportPictures } from '#src/features/sync/lib/report-pictures.ts';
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
 * `sync record`: a recording of the stage as the Mac shows and plays it.
 */
const syncRecordCommand = Command.make(
  'record',
  {
    recording: Argument.File('recording', {
      mustExist: false,
    }).pipe(Argument.withDescription('The .mov to write, in place of one that is there. A relative path starts at the folder of the stage')),
  },
  ({ recording }) => {
    return recordSync(recording);
  },
).pipe(
  Command.withDescription(
    "Record the window of the running stage and its own sound on a Mac, 60 frames a second for some seven minutes, for measure: what the software does, without the loudspeakers and the screen. The terminal needs the system's permission to record the screen. It takes macOS 15, Xcode 16 and an ffmpeg with libx264",
  ),
);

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
 * `sync pictures`: how late the picture of each hit was done, by the stage's own log.
 */
const syncPicturesCommand = Command.make(
  'pictures',
  {
    log: Argument.File('log', {
      mustExist: true,
    }).pipe(Argument.withDescription("The engine's log of a run of game --log-pictures, which played the built-in Show over the click track")),
  },
  ({ log }) => {
    return reportPictures(log);
  },
).pipe(
  Command.withDescription(
    'Print, as JSON in milliseconds, how long after its sound the picture with each strobe hit was done, before it where negative, with the time that picture took, and the pictures a second: what the stage does, without a recording. It does not see how bright the picture is, nor when the screen shows it',
  ),
);

/**
 * `sync`: how far the stage's light and sound lie apart as a person gets them.
 */
export const syncCommand = Command.make('sync').pipe(
  Command.withDescription("Measure how far the stage's light and sound lie apart in a recording of its loudspeakers and its screen"),
  Command.withSubcommands([syncTrackCommand, syncRecordCommand, syncMeasureCommand, syncPicturesCommand]),
);
