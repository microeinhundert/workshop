import { pipe, String } from 'effect';

/**
 * What a text shows and does not say: a comment, code between fences, and code in a line. A fence of
 * backticks has none after it in its line, and one that is never closed goes on to the end, as a comment
 * does. One pattern reads them all, so that what opens first hides what the others would find in it.
 */
const HIDDEN = /<!--[\s\S]*?(?:-->|(?![\s\S]))|^[\t ]*(?:[*+-][\t ]+)?(?<fence>`{3,}(?![^\n]*`)|~{3,})[\s\S]*?(?:^[\t ]*\k<fence>[`~]*[\t ]*$|(?![\s\S]))|(?<!`)(?<ticks>`+)(?!`)(?:(?!\n\n)[\s\S]){1,1000}?(?<!`)\k<ticks>(?!`)/gmu;

/**
 * What stands in the place of what is hidden, so that the words around it do not come to stand side by side.
 */
const GAP = '``';

/**
 * A text without what is hidden in it, each line ended by `\n`:
 * a text written in GitHub's web form ends them by `\r\n`.
 */
export const saidText = (text: string) => {
  return pipe(text, String.replaceAll('\r\n', '\n'), String.replaceAll(HIDDEN, GAP));
};
