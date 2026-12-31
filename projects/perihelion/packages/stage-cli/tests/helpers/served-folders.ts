import { STAGE_PORT_VARIABLE } from '@microeinhundert/perihelion-stage-files';
import { forkUntilSleeping, printedText, temporaryDirectory, untilSleeping } from '@microeinhundert/test-kit';
import { Array, Deferred, Duration, Effect, Schema, String } from 'effect';
import { TestClock, TestConsole } from 'effect/testing';

import { serveFolder } from '#src/features/served-folder/lib/served-folder.ts';
import { fetchedFrom, idOf } from '#tests/helpers/served-files.ts';

/**
 * How often the folder is looked at.
 */
const LOOK = Duration.seconds(1);

/**
 * Writes the text of a Score.
 */
const encodeScore = Schema.encodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      Track: Schema.String,
    }),
  ),
);

/**
 * A folder with a Track, its music and a Score, among files that are none of these.
 */
export const SERVED_FILES = {
  'notes.txt': 'notes',
  'scores/nightdrive.json': 'the score',
  'scores/readme.md': 'notes',
  'tracks/nightdrive/music.json': 'the music',
  'tracks/nightdrive/sound.wav': 'the sound',
  'tracks/stray.wav': 'a stray',
  'tracks/unfinished/notes.txt': 'no sound yet',
};

/**
 * The text of a Score as far as the command line reads it: the Track it is for.
 */
export const scoreFor = (track: string) => {
  return encodeScore({
    Track: track,
  });
};

/**
 * A folder with a Track, its music and a Score for it that is called `nightdrive`, and the IDs of the three.
 */
export const scoredFolder = Effect.gen(function* () {
  const track = yield* idOf('the sound');
  const score = yield* scoreFor(track);

  const folder = yield* temporaryDirectory({
    'scores/nightdrive.json': score,
    'tracks/nightdrive/music.json': 'the music',
    'tracks/nightdrive/sound.wav': 'the sound',
  });

  return {
    folder,
    music: yield* idOf('the music'),
    score: yield* idOf(score),
    track,
  };
});

/**
 * Serves a folder until the test ends: what fetches a path of it, what lets the time pass until the
 * folder has been looked at again, and what does so until a file written before has its ID.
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
  const lookedAgain = Effect.andThen(TestClock.adjust(LOOK), untilSleeping(fiber, LOOK));

  // What was there from the start has its ID from here on.
  yield* lookedAgain;

  return {
    fetched: (path: string) => {
      return fetchedFrom(port, path);
    },
    lookedAgain,
    port,
    settled: Effect.andThen(lookedAgain, lookedAgain),
  };
});

/**
 * The lines printed so far that tell an ID.
 */
export const printedIds = Effect.map(TestConsole.logLines, (lines) => {
  return Array.filter(String.split(printedText(lines), '\n'), (line) => {
    return /^(?:Music|Score|Track) /u.test(line);
  });
});
