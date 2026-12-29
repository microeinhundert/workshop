import { Array, Option, pipe, String } from 'effect';

/**
 * What a program of the Mac says of a file or an app in the first line it prints, which begins with the path. The path
 * is left out, since it means nothing to who reads the words; none where the program says nothing.
 */
export const wordsOfPath = (path: string, printed: string): Option.Option<string> => {
  return pipe(String.split(printed, '\n'), Array.headNonEmpty, String.replace(`${path}: `, ''), Option.liftPredicate(String.isNonEmpty));
};
