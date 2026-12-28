import { matchesAnyGlob } from '@microeinhundert/effect-kit';
import { type Predicate, String } from 'effect';

/**
 * A placeholder inside one segment of a path, for any name: `<name>`, or a `*` that is no part of a `**`.
 */
const NAME = /<[^>]+>|(?<!\*)\*(?!\*)/gu;

/**
 * The glob of a placeholder, which stands for at least one character.
 */
const ANY_NAME = '?*';

/**
 * Whether a path fills one written with placeholders, as a predicate over paths. A `**` segment stands for any number
 * of segments, none included.
 */
export const fillsPlaceholders = (written: string): Predicate.Predicate<string> => {
  return matchesAnyGlob([String.replaceAll(written, NAME, ANY_NAME)]);
};
