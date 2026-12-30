import { type ProcessUnfinished, runBoundedProcess, unfinishedReport } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, Function, Match, String } from 'effect';
import { type ChildProcess, ChildProcessSpawner } from 'effect/process';

import { FilmUnwritten } from '#src/features/film/model/film-failures.ts';

/**
 * How long writing a film may take before it is stopped: a minute
 * of the show at 1920 × 1080 takes about one on the M2 Max.
 */
const FILM_DEADLINE = Duration.minutes(10);

/**
 * A run of a system's film writer: its command, the film it
 * writes and what it needs where it cannot be started.
 */
interface FilmRun {
  readonly command: ChildProcess.Command;
  readonly file: string;
  readonly needs: string;
}

/**
 * What a writer that did not run to an exit code says of the way on: what it needs, where it could not be started.
 */
const nextStep = (needs: string, { reason }: ProcessUnfinished) => {
  return Match.value(reason).pipe(Match.tag('ProcessNotStarted', Function.constant(needs)), Match.tag('ProcessLost', 'ProcessSignalled', 'ProcessTimedOut', Function.constant('')), Match.exhaustive);
};

/**
 * The failure of a writer that did not run to an exit code: why, what it printed
 * before a signal ended it, and what it needs where it could not be started.
 */
const unfinishedWriter = ({ file, needs }: FilmRun) => {
  return (failure: ProcessUnfinished) => {
    const { message, output } = unfinishedReport('its writer', failure.reason);
    const parts = Array.filter([message, String.trim(output), nextStep(needs, failure)], String.isNonEmpty);

    return FilmUnwritten.make({
      message: `${file} was not written: ${Array.join(parts, '; ')}`,
    });
  };
};

/**
 * Runs a film writer to its end. Fails with `FilmUnwritten` where it
 * cannot be started, is stopped, runs past its deadline or refuses a frame.
 */
export const runFilmWriter = Effect.fn('runFilmWriter')(function* (run: FilmRun) {
  const { exitCode, stderr } = yield* runBoundedProcess(run.command, FILM_DEADLINE).pipe(Effect.mapError(unfinishedWriter(run)));

  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* FilmUnwritten.make({
      message: `${run.file} was not written: ${String.trim(stderr)}`,
    });
  }
});
