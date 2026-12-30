import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Duration, Effect, FileSystem, Number, Option, pipe, String } from 'effect';

import { LONGEST_WELCOME } from '#src/features/announcement/model/announcement.ts';

/**
 * The Stage's source, from the Launcher's folder.
 */
const STAGE_SOURCE = `${import.meta.dirname}/../../../stage/Source/Perihelion`;

/**
 * The research note on the voice, which holds how long the greeting was measured to last.
 */
const VOICE_NOTE = `${import.meta.dirname}/../../../../docs/research/announcer-voice.md`;

/**
 * The number that follows a pattern's start in a text, none where the text has no such place.
 */
const numberIn = (text: string, pattern: RegExp) => {
  return pipe(
    String.match(text, pattern),
    Option.flatMapNullishOr((match) => {
      return match[1];
    }),
    Option.flatMap(Number.parse),
  );
};

layer(NodeServices.layer)('The room the Stage gives the voice', (it) => {
  it.effect('is a quarter of a second more for a welcome than the longest the Launcher serves', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const header = yield* fileSystem.readFileString(`${STAGE_SOURCE}/Public/OpeningSound.h`);
      const room = numberIn(header, /constexpr double LongestWelcomeSeconds = ([\d.]+);/u);
      const tolerance = numberIn(header, /constexpr double WelcomeToleranceSeconds = ([\d.]+);/u);

      assert.deepStrictEqual(room, Option.some(Duration.toSeconds(LONGEST_WELCOME)));
      assert.deepStrictEqual(tolerance, Option.some(0.25));
    });
  });

  it.effect('is more than twice what the greeting lasts, which is one sentence', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      // The Stage's own check says the room of a greeting in the line it expects of one that is too long.
      const spec = yield* fileSystem.readFileString(`${STAGE_SOURCE}/Private/Tests/OpeningVoiceSpec.cpp`);
      const note = yield* fileSystem.readFileString(VOICE_NOTE);
      const roomMillis = numberIn(spec, /without the greeting of its announcement: it lasts [\d.]+ ms, and the opening has room for ([\d.]+) ms/u);
      const measured = numberIn(note, /"Ladies and gentlemen\." is ([\d.]+) s/u);

      assert.deepStrictEqual(roomMillis, Option.some(3750));
      // The same figure the real voice is held to where its files are there (`real-voice.test.ts`).
      assert.deepStrictEqual(measured, Option.some(1.59));
    });
  });
});
