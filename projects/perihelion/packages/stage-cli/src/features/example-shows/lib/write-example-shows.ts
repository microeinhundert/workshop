import { EXAMPLE_SHOWS, type ExampleShow } from '@microeinhundert/perihelion-score/examples';
import { hashOf } from '@microeinhundert/perihelion-stage-files';
import { Console, Effect, FileSystem, Path, Schema, Stream, Struct } from 'effect';

import { HeardMusic, soundOf } from '#src/features/example-shows/model/example-sound.ts';

/**
 * Reads what a sound is made from out of an example's music, which the package it comes from has checked.
 */
const decodeHeardMusic = Schema.decodeUnknownEffect(HeardMusic);

/**
 * Writes a document with an indent, as a person who changes it reads it.
 */
const encodeDocument = Schema.encodeEffect(
  Schema.fromJsonString(Schema.JsonObject, {
    space: 2,
  }),
);

/**
 * What is written of an example: a sound made from its music, and the
 * two documents, which name that sound's ID for their Track. The examples
 * come with their package, which checks them, so a failure here is a defect.
 */
const filesOf = Effect.fnUntraced(function* ({ music, score }: ExampleShow) {
  const heard = yield* decodeHeardMusic(music);
  const sound = soundOf(heard);
  const track = yield* hashOf(Stream.make(sound));

  const named = {
    Track: track,
  };

  return {
    music: yield* encodeDocument(Struct.assign(music, named)),
    score: yield* encodeDocument(Struct.assign(score, named)),
    sound,
  };
}, Effect.orDie);

/**
 * Makes a folder with the folders above it, where there is none.
 */
const makeFolder = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem.makeDirectory(folder, {
    recursive: true,
  });
});

/**
 * Writes an example into a folder as a Stage is served it: its Track with its music, and its Score.
 */
const writeExample = Effect.fnUntraced(function* (folder: string, example: ExampleShow) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const track = path.join(folder, 'tracks', example.name);
  const score = path.join(folder, 'scores', `${example.name}.json`);
  const files = yield* filesOf(example);

  yield* Effect.andThen(makeFolder(track), makeFolder(path.dirname(score)));
  yield* fileSystem.writeFile(path.join(track, 'sound.wav'), files.sound);
  yield* fileSystem.writeFileString(path.join(track, 'music.json'), files.music);
  yield* fileSystem.writeFileString(score, files.score);
  yield* Console.log(`wrote ${score} and its Track`);
});

/**
 * Writes the examples of the Score's format into a folder that `game` and `capture` serve,
 * each with a sound made from its music, over files of the same names there.
 */
export const writeExampleShows = Effect.fn('writeExampleShows')(function* (folder: string) {
  yield* Effect.forEach(
    EXAMPLE_SHOWS,
    (example) => {
      return writeExample(folder, example);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});
