import { WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Effect, FileSystem } from 'effect';
import { ChildProcess } from 'effect/process';

import { runFilmWriter } from '#src/features/film/api/film-run.ts';
import { FilmUnwritten } from '#src/features/film/model/film-failures.ts';
import type { Film } from '#src/features/film/model/film.ts';

/**
 * What `ffmpeg` makes of a frame: without an odd picture's last row and column, which
 * H.264 has no place for, and in the one layout of colours every player of it reads.
 */
const PICTURE = 'crop=trunc(iw/2)*2:trunc(ih/2)*2:0:0,scale=out_color_matrix=bt709,format=yuv420p';

/**
 * How `ffmpeg` marks the film's colours: as sRGB's, which the capture wrote.
 */
const COLOURS = ['-color_primaries', 'bt709', '-color_trc', 'iec61966-2-1', '-colorspace', 'bt709'];

/**
 * What `ffmpeg` is told of a film: every PNG of the folder in the order of its name, H.264
 * with a whole picture at least once a second so that a player jumps to any moment at once.
 */
const optionsOf = ({ bitRate, frameRate }: Film, output: string) => {
  const reading = ['-framerate', `${frameRate}`, '-pattern_type', 'glob', '-i', '*.png'];
  const encoding = ['-vf', PICTURE, '-c:v', 'libx264', '-b:v', `${bitRate}`, '-g', `${frameRate}`, ...COLOURS];

  // Without `-xerror` a frame that cannot be read is left out, and the film ends as if it were whole.
  return ['-v', 'error', '-xerror', '-y', ...reading, ...encoding, '-movflags', '+faststart', '-f', 'mp4', output];
};

/**
 * Writes every PNG of a folder as a film on Linux, which has no encoder of its own, with `ffmpeg`:
 * beside its place first, since `ffmpeg` writes into the file it is given, and in its place once whole.
 */
export const writeFilmOnLinux = Effect.fn('writeFilmOnLinux')(function* (film: Film) {
  const fileSystem = yield* FileSystem.FileSystem;
  const { file, folder } = film;
  const part = `${file}.part`;

  const command = ChildProcess.make('ffmpeg', optionsOf(film, part), {
    cwd: folder,
    forceKillAfter: WRITE_GRACE,
    stdin: 'ignore',
  });

  const written = runFilmWriter({
    command,
    file,
    needs: 'it needs ffmpeg with libx264, which the package `ffmpeg` of the distribution brings',
  });

  const placed = Effect.mapError(fileSystem.rename(part, file), ({ message }) => {
    return FilmUnwritten.make({
      message: `${file} was not written: ${message}`,
    });
  });

  const removed = fileSystem.remove(part, {
    force: true,
  });

  yield* Effect.ensuring(Effect.andThen(written, placed), Effect.ignore(removed));
});
