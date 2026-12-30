import { Effect, Match } from 'effect';

import { writeFilmOnLinux } from '#src/features/film/api/linux-film-writer.ts';
import { writeFilmOnMac } from '#src/features/film/api/mac-film-writer.ts';
import type { Film } from '#src/features/film/model/film.ts';
import { HostPlatform } from '#src/shared/api/host-platform.ts';

/**
 * Writes the named frames of a folder, all of its PNGs, as a film, in place of what stands at its path once
 * the film is whole. Fails with `FilmUnwritten`, naming the film and the reason, and leaves the path as it was, where
 * the writer cannot be started, is stopped, runs past its deadline or meets a frame it cannot take.
 */
export const writeFilm = Effect.fn('writeFilm')(function* (film: Film, frames: readonly string[]) {
  const { name } = yield* HostPlatform;

  yield* Match.value(name).pipe(
    Match.when('Linux', () => {
      return writeFilmOnLinux(film);
    }),
    Match.when('Mac', () => {
      return writeFilmOnMac(film, frames);
    }),
    Match.exhaustive,
  );
});
