import { pipe, String } from 'effect';

/**
 * How many hexadecimal digits of a text's fingerprint name the entry it identifies.
 */
const KEY_LENGTH = 16;

/**
 * The name of the entry in a folder of the session state that a text identifies, from the text's fingerprint (its
 * SHA-256 digest in hexadecimal): the folder and the first digits of the fingerprint, so the same text names the same
 * entry, whatever characters it holds.
 */
export const keyedName = (folder: string, fingerprint: string) => {
  return `${folder}/${pipe(fingerprint, String.slice(0, KEY_LENGTH))}`;
};
