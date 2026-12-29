import { Effect, Path } from 'effect';

import type { VoicePlace } from '#src/features/announcement/api/threaded-voice.ts';

/**
 * The name of the program of the voice's thread, in the folder of the app's main program.
 */
export const VOICE_PROGRAM = 'voice-thread.js';

/**
 * Where a build has its voice, from the folder of its main program: the
 * thread's program beside it, and the model in `voice/` beside the build.
 */
export const voicePlaceOf = Effect.fn('voicePlaceOf')(function* (programFolder: string) {
  const path = yield* Path.Path;

  const place: VoicePlace = {
    folder: path.join(programFolder, '..', '..', 'voice'),
    program: path.join(programFolder, VOICE_PROGRAM),
  };

  return place;
});
