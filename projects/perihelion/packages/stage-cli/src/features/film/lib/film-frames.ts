import { Array, Console, Effect, Function, Number, Option, Path } from 'effect';

import { sequenceFrames } from '#src/features/captures/api/sequence-frames.ts';
import { writeFilm } from '#src/features/film/api/film-writer.ts';
import { filmBeside } from '#src/features/film/model/film.ts';
import { counted } from '#src/shared/model/counted.ts';

/**
 * What a command line asks a film of: the folder of its frames, how many pass in a second, how many million bits a
 * second of it takes on average, and the file, where it names one.
 */
interface FilmFlags {
  readonly folder: string;
  readonly frameRate: number;
  readonly megabits: number;
  readonly output: Option.Option<string>;
}

/**
 * The bits of a megabit.
 */
const BITS_PER_MEGABIT = 1_000_000;

/**
 * Writes the frames of a folder, in the order of their names, as a film, and prints
 * its path, frames and length. Fails with `SequenceTooShort` where the folder holds
 * fewer than two frames, and with `FilmUnwritten` where they do not become a film.
 */
export const filmFrames = Effect.fn('filmFrames')(function* ({ folder, frameRate, megabits, output }: FilmFlags) {
  const path = yield* Path.Path;
  const { first, rest } = yield* sequenceFrames(folder);
  const frames = Array.prepend(rest, first);
  const source = path.resolve(folder);
  const file = path.resolve(Option.getOrElse(output, Function.constant(filmBeside(source))));

  yield* writeFilm(
    {
      bitRate: megabits * BITS_PER_MEGABIT,
      file,
      folder: source,
      frameRate,
    },
    frames,
  );
  yield* Console.log(`filmed ${file}: ${counted(frames.length, 'frame')}, ${Number.round(frames.length / frameRate, 1)} s`);
});
