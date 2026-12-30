import { unindent } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Path } from 'effect';

import { downloadPinned, isPinned } from '#src/features/voice/api/voice-download.ts';
import { DOWNLOADED_FILES, LICENSES_FOLDER, PACKAGED_FILES } from '#src/features/voice/model/voice-files.ts';

/**
 * What the voice is made of and under which licences, for whoever gets the Launcher.
 */
const NOTICE = unindent`
  The voice of the Launcher

  phonon-31m-en, the speech model, by Gradium
    https://huggingface.co/gradium/phonon-31m-en
    Apache License 2.0: phonon-model-and-voice.txt

  Vyrmathrax, the voice, from phonon-voices by Gradium
    https://huggingface.co/gradium/phonon-voices
    Apache License 2.0: phonon-model-and-voice.txt

  phonon-tts, the package that runs the model, by Gradium
    MIT or Apache License 2.0: phonon-tts-mit.txt, phonon-tts-apache.txt
    What it is built with: phonon-tts-third-parties.md

  The files are unchanged. The Launcher trims, evens out and levels what the voice says.
`;

/**
 * Where the voice is put, and where the package `phonon-tts` is.
 */
interface VoiceFolders {
  readonly folder: string;
  readonly packageFolder: string;
}

/**
 * Puts the runtime of the model and the licences of the whole voice into its folder.
 */
const copyPackaged = Effect.fnUntraced(function* ({ folder, packageFolder }: VoiceFolders) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const licenses = path.join(folder, LICENSES_FOLDER);

  yield* fileSystem.makeDirectory(licenses, {
    recursive: true,
  });
  yield* Effect.forEach(
    PACKAGED_FILES,
    ({ name, source }) => {
      return fileSystem.copyFile(path.join(packageFolder, source), path.join(folder, name));
    },
    {
      concurrency: 'unbounded',
      discard: true,
    },
  );
  yield* fileSystem.writeFileString(path.join(licenses, 'notice.txt'), `${NOTICE}\n`);
});

/**
 * Brings the voice of the Launcher into a folder: downloads what is not there yet, each
 * file held to its pinned hash, and copies what comes with the package `phonon-tts`,
 * with the licences of all of it. Gives the names of the files it downloaded.
 */
export const fetchVoice = Effect.fn('fetchVoice')(function* (folders: VoiceFolders) {
  const path = yield* Path.Path;

  yield* copyPackaged(folders);

  const missing = yield* Effect.filter(
    DOWNLOADED_FILES,
    Effect.fnUntraced(function* (file) {
      const isThere = yield* isPinned(path.join(folders.folder, file.name), file);

      return !isThere;
    }),
    {
      concurrency: 1,
    },
  );

  yield* Effect.forEach(
    missing,
    (file) => {
      return downloadPinned(path.join(folders.folder, file.name), file);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return Array.map(missing, ({ name }) => {
    return name;
  });
});

/**
 * What is printed of the files a fetch downloaded.
 */
export const fetchedText = (downloaded: readonly string[]): string => {
  if (Array.isReadonlyArrayEmpty(downloaded)) {
    return 'the voice is there already';
  }

  return `fetched ${Array.join(downloaded, ', ')}`;
};
