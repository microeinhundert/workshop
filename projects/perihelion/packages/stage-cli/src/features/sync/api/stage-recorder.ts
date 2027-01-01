import { type ProcessUnfinished, runBoundedProcess, unfinishedReport, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { packageRoot } from '@microeinhundert/workspaces';
import { Array, Duration, Effect, FileSystem, Path, type PlatformError, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { RECORDING_SECONDS } from '#src/features/sync/model/click-track.ts';
import { StageUnrecorded } from '#src/features/sync/model/sync-failures.ts';
import { HostPlatform } from '#src/shared/api/host-platform.ts';

/**
 * The program that records the stage's window and its own sound (ScreenCaptureKit), below this
 * package's root. Xcode's Swift runs it: `screencapture` records no sound that the Mac plays.
 */
const RECORDER = 'tooling/sync/RecordStage.swift';

/**
 * How long a recording may take beyond its own length: to compile the
 * program, and for a person to answer whether it may record the screen.
 */
const RECORDING_ROOM = Duration.minutes(3);

/**
 * How long it may take to write the frames that were left out.
 */
const FILLING_DEADLINE = Duration.minutes(5);

/**
 * The failure of a program of a recording that did not run to an exit code:
 * why, and what it printed before a signal ended it.
 */
const unfinished = (tool: string) => {
  return (failure: ProcessUnfinished) => {
    const { message, output } = unfinishedReport(tool, failure.reason);
    const parts = Array.filter([message, String.trim(output)], String.isNonEmpty);

    return StageUnrecorded.make({
      cause: failure,
      message: `The stage was not recorded: ${Array.join(parts, '; ')}`,
    });
  };
};

/**
 * The failure of the folder a recording goes through.
 */
const unwritable = (failure: PlatformError.PlatformError) => {
  return Effect.fail(
    StageUnrecorded.make({
      cause: failure,
      message: `The stage was not recorded: ${failure.message}`,
    }),
  );
};

/**
 * Records the stage into a file that has a frame only where the picture changed, as the system writes
 * it. What the program says goes to the terminal as it says it, since a person acts on it meanwhile.
 */
const recordChanges = Effect.fnUntraced(function* (file: string) {
  const path = yield* Path.Path;
  // A package always has its manifest.
  const root = yield* packageRoot(import.meta.dirname).pipe(Effect.orDie);

  const command = ChildProcess.make('xcrun', ['swift', path.join(root, RECORDER), file, `${RECORDING_SECONDS}`], {
    forceKillAfter: WRITE_GRACE,
    stderr: 'inherit',
    stdin: 'ignore',
  });

  const deadline = Duration.sum(Duration.seconds(RECORDING_SECONDS), RECORDING_ROOM);
  const { exitCode } = yield* runBoundedProcess(command, deadline).pipe(Effect.mapError(unfinished("the recorder, which takes Xcode's Swift,")));

  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* StageUnrecorded.make({
      message: 'The stage was not recorded, for the reason above',
    });
  }
});

/**
 * Runs `ffmpeg` with the arguments. Fails with `StageUnrecorded`, in its words, where it does not end with 0.
 */
const runFfmpeg = Effect.fnUntraced(function* (args: readonly string[]) {
  const command = ChildProcess.make('ffmpeg', args, {
    forceKillAfter: WRITE_GRACE,
    stdin: 'ignore',
  });

  const { exitCode, stderr } = yield* runBoundedProcess(command, FILLING_DEADLINE).pipe(Effect.mapError(unfinished('ffmpeg')));

  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* StageUnrecorded.make({
      message: `The stage was not recorded: ${String.trim(stderr)}`,
    });
  }
});

/**
 * Has `ffmpeg` write one small picture to nowhere, as it will write the recording's: not every one has this encoder.
 */
const tryEncoder = runFfmpeg(['-v', 'error', '-nostdin', '-f', 'lavfi', '-i', 'color=size=64x64:duration=0.1', '-c:v', 'libx264', '-f', 'null', '-']);

/**
 * Writes a recording again with 60 frames a second, the last one repeated where nothing changed. Each change goes to
 * the next of them and never to one before it, so a light still comes between the last frame without it and the first.
 */
const fillFrames = (changes: string, filled: string) => {
  return runFfmpeg(['-v', 'error', '-nostdin', '-i', changes, '-vf', 'fps=60:round=up', '-c:v', 'libx264', '-preset', 'veryfast', '-c:a', 'copy', filled]);
};

/**
 * Records the stage in a folder beside the recording, and then puts it in its place: of
 * an older one at once, and only when it is whole. Where only its frames cannot be filled in,
 * what was recorded is kept beside it, since a person waited seven minutes for it.
 */
const recordBeside = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const folder = yield* fileSystem.makeTempDirectoryScoped({
    directory: path.dirname(file),
    prefix: '.recording-',
  });

  const changes = path.join(folder, 'changes.mov');
  const filled = path.join(folder, 'filled.mov');

  yield* recordChanges(changes);

  yield* Effect.catchTag(
    fillFrames(changes, filled),
    'StageUnrecorded',
    Effect.fnUntraced(function* (failure) {
      const { dir, name } = path.parse(file);
      const kept = path.join(dir, `${name}.changes.mov`);
      yield* fileSystem.rename(changes, kept);

      return yield* StageUnrecorded.make({
        cause: failure,
        message: `${failure.message}. What was recorded is kept as ${kept}, with a frame only where the picture changed`,
      });
    }),
  );

  yield* fileSystem.rename(filled, file);
}, Effect.scoped);

/**
 * Records the window of the stage that runs and the sound its program plays, for as long as the click track takes and
 * a person needs to start the Show. Fails with `StageUnrecorded` on Linux, where no stage is open, where the terminal
 * may not record the screen and where the recording breaks off; what it takes is asked for before it records.
 */
export const recordStage = Effect.fn('recordStage')(function* (file: string) {
  const { name } = yield* HostPlatform;

  if (name !== 'Mac') {
    return yield* StageUnrecorded.make({
      message: 'The stage is recorded only on a Mac. Film it with a telephone instead, or record it with a program of your system that writes every frame',
    });
  }

  yield* tryEncoder;
  yield* Effect.catchTag(recordBeside(file), 'PlatformError', unwritable);
});
