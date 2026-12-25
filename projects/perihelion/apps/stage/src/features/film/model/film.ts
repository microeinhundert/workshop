import { pipe, Schema, String } from 'effect';

/**
 * A film to write: its file, the folder of its frames, how many of them pass in a second, and the bits a second of it
 * takes on average.
 */
export interface Film {
  readonly bitRate: number;
  readonly file: string;
  readonly folder: string;
  readonly frameRate: number;
}

/**
 * The ending of a film's file, whose container (MPEG-4) the Mac's players and every browser open.
 */
const FILM_ENDING = '.mp4';

/**
 * The file of a film, as a command line names it.
 */
export const FilmFile = Schema.String.check(
  Schema.isEndingWith(FILM_ENDING, {
    expected: `a file that ends in ${FILM_ENDING}`,
  }),
);

/**
 * The ending of the folder a capture writes its sequence into.
 */
const SEQUENCE_ENDING = /\.frames$/u;

/**
 * The file a folder's film is written to where none is named: beside the folder, under the capture's name.
 */
export const filmBeside = (folder: string) => {
  return pipe(folder, String.replace(SEQUENCE_ENDING, ''), String.concat(FILM_ENDING));
};
