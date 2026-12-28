import { LONGEST_ARTIST_NAME } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { String } from 'effect';

/**
 * What a person writes into a field, by its label.
 */
export interface FilledField {
  readonly label: string;
  readonly text: string;
}

/**
 * A name as long as one may be, in the widest letters.
 */
export const LONGEST_NAME = String.repeat('W', LONGEST_ARTIST_NAME);

/**
 * As much as there is time to say, in the widest letters.
 */
export const LONGEST_SAID = String.repeat('W', 64);

/**
 * Writes into both fields of the page before a Show: the artist first, without which nothing can be written into the
 * other.
 */
export const filled = (artist: string, sayAs: string): readonly FilledField[] => {
  return [
    {
      label: 'Artist',
      text: artist,
    },
    {
      label: 'Say it as',
      text: sayAs,
    },
  ];
};
