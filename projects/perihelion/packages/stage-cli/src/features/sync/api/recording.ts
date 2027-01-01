import { type ProcessUnfinished, runBoundedProcess, unfinishedReport, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, FileSystem, Function, Match, Path, type PlatformError, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { frameLevels, TIME_UNITS } from '#src/features/sync/model/frame-levels.ts';
import { SOUND_RATE } from '#src/features/sync/model/heard-clicks.ts';
import { RecordingUnreadable } from '#src/features/sync/model/sync-failures.ts';

/**
 * How long reading a recording may take before it is stopped: a film of seven minutes in a telephone's
 * largest picture has some 25,000 frames, which a processor decodes at far more than 20 a second.
 */
const READING_DEADLINE = Duration.minutes(20);

/**
 * The file `ffmpeg` writes the brightness of each frame to.
 */
const LIGHT_FILE = 'light.txt';

/**
 * The file it writes the sound to.
 */
const SOUND_FILE = 'sound.raw';

/**
 * What becomes of the picture: each frame, shown when it was, as its time and the mean of its grey. The
 * time is in units small enough that the seconds `ffmpeg` prints beside it, which it rounds, are not needed.
 */
const LIGHT = ['-map', '0:v:0', '-vf', `settb=1/${TIME_UNITS},scale=160:-2:flags=area,format=gray,signalstats,metadata=mode=print:key=lavfi.signalstats.YAVG:file=${LIGHT_FILE}`, '-fps_mode', 'passthrough', '-f', 'null', '-'];

/**
 * What becomes of the sound: one channel of 16-bit samples, filled up with silence where the recording has
 * none, so that the place of a sample is its time, counted from the same moment as the frames'. Without
 * `min_hard_comp`, a gap of less than a tenth of a second would be closed up, and all after it heard too early.
 */
const SOUND = ['-map', '0:a:0', '-af', `aresample=${SOUND_RATE}:async=1:min_hard_comp=0.005:first_pts=0`, '-ac', '1', '-f', 's16le', SOUND_FILE];

/**
 * What a reading that did not run to an exit code says of the way on: what it needs, where it could not be started.
 */
const nextStep = ({ reason }: ProcessUnfinished) => {
  return Match.value(reason).pipe(Match.tag('ProcessNotStarted', Function.constant('it takes ffmpeg, from the package of that name')), Match.tag('ProcessLost', 'ProcessSignalled', 'ProcessTimedOut', Function.constant('')), Match.exhaustive);
};

/**
 * The failure of a reading that did not run to an exit code: why, what it printed
 * before a signal ended it, and what it needs where it could not be started.
 */
const unfinishedReading = (file: string) => {
  return (failure: ProcessUnfinished) => {
    const { message, output } = unfinishedReport('ffmpeg', failure.reason);
    const parts = Array.filter([message, String.trim(output), nextStep(failure)], String.isNonEmpty);

    return RecordingUnreadable.make({
      cause: failure,
      message: `${file} was not read: ${Array.join(parts, '; ')}`,
    });
  };
};

/**
 * The failure of the folder and the files a reading goes through.
 */
const unreadable = (file: string) => {
  return (failure: PlatformError.PlatformError) => {
    return RecordingUnreadable.make({
      cause: failure,
      message: `${file} was not read: ${failure.message}`,
    });
  };
};

/**
 * Reads how bright each frame of a recording is and what is heard in it, both on one clock that starts with the
 * recording. Fails with `RecordingUnreadable` where `ffmpeg` is not there or the file lacks a picture or a sound.
 */
export const readRecording = Effect.fn('readRecording')(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* Effect.mapError(fileSystem.makeTempDirectoryScoped(), unreadable(file));

  // It runs in the folder since a path within a filter would need its colons and backslashes escaped.
  const command = ChildProcess.make('ffmpeg', ['-v', 'error', '-nostdin', '-i', path.resolve(file), ...LIGHT, ...SOUND], {
    cwd: folder,
    forceKillAfter: WRITE_GRACE,
    stdin: 'ignore',
  });

  const { exitCode, stderr } = yield* runBoundedProcess(command, READING_DEADLINE).pipe(Effect.mapError(unfinishedReading(file)));

  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* RecordingUnreadable.make({
      message: `${file} was not read: ${String.trim(stderr)}`,
    });
  }

  const light = yield* Effect.mapError(fileSystem.readFileString(path.join(folder, LIGHT_FILE)), unreadable(file));
  const sound = yield* Effect.mapError(fileSystem.readFile(path.join(folder, SOUND_FILE)), unreadable(file));

  return {
    frames: frameLevels(light),
    // A copy, since the bytes as read may start at an odd place of their
    // memory. Not `slice`, which Node's own kind of bytes answers with a view.
    sound: new Int16Array(new Uint8Array(sound).buffer),
  };
}, Effect.scoped);
