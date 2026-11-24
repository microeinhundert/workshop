import { Function, Option, String } from 'effect';

import { presentText } from '#src/shared/lib/present-text.ts';

/**
 * The longest caption a tile, a folder or the viewer's title shows of a prompt.
 */
const CAPTION_LENGTH = 80;

/**
 * The caption of an image or group whose prompt was not saved.
 */
const UNCAPTIONED = 'Person composition';

/**
 * What ends a caption cut short of its prompt.
 */
const ELLIPSIS = '…';

/**
 * A prompt's text cut to the caption length, ending in an ellipsis when it had to be cut.
 */
const shortened = (text: string) => {
  if (text.length <= CAPTION_LENGTH) {
    return text;
  }

  return String.concat(String.trimEnd(String.takeLeft(text, CAPTION_LENGTH - ELLIPSIS.length)), ELLIPSIS);
};

/**
 * The caption of a prompt: its trimmed text, cut short with an ellipsis past the caption length, or the neutral caption
 * when no prompt with text was saved.
 */
export const captionOf = (prompt: string | undefined) => {
  return presentText(String.trim(prompt ?? '')).pipe(Option.map(shortened), Option.getOrElse(Function.constant(UNCAPTIONED)));
};
