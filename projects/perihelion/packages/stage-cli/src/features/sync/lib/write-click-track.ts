import { Console, Effect, FileSystem, Path } from 'effect';

import { CLICK_TRACK_RATE, clickTrackSamples } from '#src/features/sync/model/click-track.ts';
import { wavFile } from '#src/shared/model/wav-file.ts';

/**
 * Writes the click track into a folder as `game` serves a Track, over one that is there.
 */
export const writeClickTrack = Effect.fn('writeClickTrack')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = path.join(folder, 'tracks', 'clicks', 'sound.wav');

  yield* fileSystem.makeDirectory(path.dirname(file), {
    recursive: true,
  });
  yield* fileSystem.writeFile(file, wavFile(clickTrackSamples(), CLICK_TRACK_RATE));
  yield* Console.log(`wrote ${file}`);
});
