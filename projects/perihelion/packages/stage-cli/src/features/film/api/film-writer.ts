import { type ProcessUnfinished, runBoundedProcess, unfinishedReport, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { packageRoot } from '@microeinhundert/workspaces';
import { Array, Duration, Effect, Function, Match, Path, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { FilmUnwritten } from '#src/features/film/model/film-failures.ts';
import type { Film } from '#src/features/film/model/film.ts';

/**
 * How long writing a film may take before it is stopped: a minute
 * of the show at 1920 × 1080 takes about one on the M2 Max.
 */
const FILM_DEADLINE = Duration.minutes(10);

/**
 * The program that writes a film with the Mac's own encoder (AVFoundation), below this package's
 * root. Xcode's Swift runs it, so nothing is installed for it: `ffmpeg` would be one more tool
 * to install, and `avconvert`, the only film tool macOS brings, reads films and no pictures.
 */
const WRITER = 'tooling/film/WriteFilm.swift';

/**
 * The command that writes a film of the named frames, run in
 * their folder so that thousands of names fit one command line.
 */
const writerCommand = Effect.fnUntraced(function* ({ bitRate, file, folder, frameRate }: Film, frames: readonly string[]) {
  const path = yield* Path.Path;
  // A package always has its manifest.
  const root = yield* packageRoot(import.meta.dirname).pipe(Effect.orDie);

  return ChildProcess.make('xcrun', ['swift', path.join(root, WRITER), file, `${frameRate}`, `${bitRate}`, ...frames], {
    cwd: folder,
    forceKillAfter: WRITE_GRACE,
    stdin: 'ignore',
  });
});

/**
 * What a writer that did not run to an exit code says of the way on: what it needs, where it could not be started.
 */
const nextStep = ({ reason }: ProcessUnfinished) => {
  return Match.value(reason).pipe(
    Match.tag('ProcessNotStarted', () => {
      return `it needs a Mac with Xcode, whose Swift runs ${WRITER}`;
    }),
    Match.tag('ProcessLost', 'ProcessSignalled', 'ProcessTimedOut', Function.constant('')),
    Match.exhaustive,
  );
};

/**
 * The failure of a writer that did not run to an exit code: why, what it printed
 * before a signal ended it, and what it needs where it could not be started.
 */
const unfinishedWriter = ({ file }: Film) => {
  return (failure: ProcessUnfinished) => {
    const { message, output } = unfinishedReport('its writer', failure.reason);
    const parts = Array.filter([message, String.trim(output), nextStep(failure)], String.isNonEmpty);

    return FilmUnwritten.make({
      message: `${file} was not written: ${Array.join(parts, '; ')}`,
    });
  };
};

/**
 * Writes the named frames of a folder as a film with the Mac's own encoder, in place of what stands at its path once
 * the film is whole. Fails with `FilmUnwritten`, naming the film and the reason, and leaves the path as it was, where
 * the writer cannot be started, is stopped, runs past its deadline or meets a frame it cannot take.
 */
export const writeFilm = Effect.fn('writeFilm')(function* (film: Film, frames: readonly string[]) {
  const command = yield* writerCommand(film, frames);
  const { exitCode, stderr } = yield* runBoundedProcess(command, FILM_DEADLINE).pipe(Effect.mapError(unfinishedWriter(film)));

  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* FilmUnwritten.make({
      message: `${film.file} was not written: ${String.trim(stderr)}`,
    });
  }
});
