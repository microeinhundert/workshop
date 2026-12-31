import { STAGE_PORT_VARIABLE } from '@microeinhundert/perihelion-stage-files';
import { forkUntilSleeping, printedText, untilSleeping } from '@microeinhundert/test-kit';
import { Array, Deferred, Duration, Effect, String } from 'effect';
import { TestClock, TestConsole } from 'effect/testing';

import { serveFolder } from '#src/features/served-folder/lib/served-folder.ts';
import { fetchedFrom } from '#tests/helpers/served-files.ts';

/**
 * How often the folder is looked at.
 */
const LOOK = Duration.seconds(1);

/**
 * A folder with a Track and a Score, among files that are neither.
 */
export const SERVED_FILES = {
  'notes.txt': 'notes',
  'scores/nightdrive.json': 'the score',
  'scores/readme.md': 'notes',
  'tracks/nightdrive/music.json': 'the music',
  'tracks/nightdrive/sound.wav': 'the sound',
  'tracks/stray.wav': 'a stray',
  'tracks/unfinished/music.json': 'no sound yet',
};

/**
 * Serves a folder until the test ends: what fetches a path of it,
 * and what lets the time pass until the folder has been looked at again.
 */
export const serving = Effect.fnUntraced(function* (folder: string) {
  const given = yield* Deferred.make<string>();

  const fiber = yield* forkUntilSleeping(
    serveFolder(folder).pipe(
      Effect.tap((variables) => {
        return Deferred.succeed(given, variables[STAGE_PORT_VARIABLE]);
      }),
      Effect.andThen(Effect.never),
      Effect.scoped,
    ),
    LOOK,
  );

  const port = yield* Deferred.await(given);

  return {
    fetched: (path: string) => {
      return fetchedFrom(port, path);
    },
    lookedAgain: Effect.andThen(TestClock.adjust(LOOK), untilSleeping(fiber, LOOK)),
    port,
  };
});

/**
 * The lines printed so far.
 */
export const printedLines = Effect.map(TestConsole.logLines, (lines) => {
  return Array.filter(String.split(printedText(lines), '\n'), String.isNonEmpty);
});
