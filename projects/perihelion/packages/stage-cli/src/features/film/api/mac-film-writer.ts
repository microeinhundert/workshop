import { WRITE_GRACE } from '@microeinhundert/effect-kit';
import { packageRoot } from '@microeinhundert/workspaces';
import { Effect, Path } from 'effect';
import { ChildProcess } from 'effect/process';

import { runFilmWriter } from '#src/features/film/api/film-run.ts';
import type { Film } from '#src/features/film/model/film.ts';

/**
 * The program that writes a film with the Mac's own encoder (AVFoundation), below this package's
 * root. Xcode's Swift runs it, so nothing is installed for it on a Mac: `ffmpeg` would be one more
 * tool there, and `avconvert`, the only film tool macOS brings, reads films and no pictures.
 */
const WRITER = 'tooling/film/WriteFilm.swift';

/**
 * Writes the named frames of a folder as a film on a Mac. It runs in their folder so that thousands of names fit one
 * command line, and puts the film in its place itself once it is whole.
 */
export const writeFilmOnMac = Effect.fn('writeFilmOnMac')(function* ({ bitRate, file, folder, frameRate }: Film, frames: readonly string[]) {
  const path = yield* Path.Path;
  // A package always has its manifest.
  const root = yield* packageRoot(import.meta.dirname).pipe(Effect.orDie);

  const command = ChildProcess.make('xcrun', ['swift', path.join(root, WRITER), file, `${frameRate}`, `${bitRate}`, ...frames], {
    cwd: folder,
    forceKillAfter: WRITE_GRACE,
    stdin: 'ignore',
  });

  yield* runFilmWriter({
    command,
    file,
    needs: `it needs Xcode, whose Swift runs ${WRITER}`,
  });
});
