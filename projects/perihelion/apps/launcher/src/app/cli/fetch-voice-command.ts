import { NodeHttpClient } from '@effect/platform-node';
import { Array, Console, Effect, Function, Path } from 'effect';
import { Command } from 'effect/cli';
import { HttpClient, Url } from 'effect/http';

import { fetchVoice } from '#src/features/announcement/lib/fetch-voice.ts';

/**
 * The folder of the voice in the Launcher's, which git ignores.
 */
const VOICE_FOLDER = `${import.meta.dirname}/../../../voice`;

/**
 * Brings the voice, and prints what it downloaded for it.
 */
const bringVoice = Effect.fn('bringVoice')(function* () {
  const path = yield* Path.Path;
  const manifestUrl = yield* Effect.fromResult(Url.fromString(import.meta.resolve('phonon-tts/package.json')));
  const manifest = yield* path.fromFileUrl(manifestUrl);

  const downloaded = yield* fetchVoice({
    folder: VOICE_FOLDER,
    packageFolder: path.dirname(manifest),
  }).pipe(
    // Who serves the voice is told nothing of who fetches it, not even the number of a trace.
    Effect.provideService(HttpClient.TracerDisabledWhen, Function.constTrue),
  );

  if (Array.isReadonlyArrayEmpty(downloaded)) {
    return yield* Console.log('the voice is there already');
  }

  yield* Console.log(`fetched ${Array.join(downloaded, ', ')}`);
});

/**
 * `fetch-voice`: puts the voice of the Opening beside the Launcher's build.
 */
export const fetchVoiceCommand = Command.make('fetch-voice', {}, bringVoice).pipe(
  Command.withDescription(
    "Fetch the voice that announces the artists (65 MB from Gradium's repositories on Hugging Face), check each file's hash and put it into voice/ with its licences, from where the Launcher runs and is packaged with it; it fetches nothing that is there already",
  ),
  // It alone of the commands asks the network.
  Command.provide(NodeHttpClient.layerUndici),
);
