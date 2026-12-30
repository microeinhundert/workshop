import { NodeHttpClient } from '@effect/platform-node';
import { Console, Effect, Function, Path } from 'effect';
import { Command } from 'effect/cli';
import { HttpClient } from 'effect/http';

import { voicePackageOf } from '#src/features/voice/api/voice-package.ts';
import { fetchedText, fetchVoice } from '#src/features/voice/lib/fetch-voice.ts';
import { launcherProjectIn } from '#src/shared/api/launcher-project.ts';

/**
 * The folder of the voice in the Launcher's, which git ignores.
 */
const VOICE_FOLDER = 'voice';

/**
 * Brings the voice, and prints what it downloaded for it.
 */
const bringVoice = Effect.fn('bringVoice')(function* () {
  const path = yield* Path.Path;
  const { folder } = yield* launcherProjectIn('.');

  const downloaded = yield* fetchVoice({
    folder: path.join(folder, VOICE_FOLDER),
    packageFolder: yield* voicePackageOf(folder),
  }).pipe(
    // Who serves the voice is told nothing of who fetches it, not even the number of a trace.
    Effect.provideService(HttpClient.TracerDisabledWhen, Function.constTrue),
  );

  yield* Console.log(fetchedText(downloaded));
});

/**
 * `fetch-voice`: puts the voice of the Opening beside the Launcher's build.
 */
export const fetchVoiceCommand = Command.make('fetch-voice', {}, bringVoice).pipe(
  Command.withDescription(
    "Fetch the voice that announces the artists (65 MB from Gradium's repositories on Hugging Face), check each file's hash and put it into the Launcher's voice/ with its licences, from where the Launcher runs and is packaged with it; it fetches nothing that is there already",
  ),
  // It alone of the commands asks the network.
  Command.provide(NodeHttpClient.layerUndici),
);
