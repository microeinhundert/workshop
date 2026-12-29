import { pipe, type Predicate, String } from 'effect';

import type { Word } from '#src/features/syntax/model/syntax-tree.ts';
import { wordText } from '#src/features/syntax/model/word-text.ts';

/**
 * What stands before each expansion a script holds from the shell around it: a character Unicode keeps for a program's
 * own use. The shell expands `$F` in `sh -c "ls '$F'"` before the script is one, so whatever quotes the script puts
 * around it, the text there is no text of the script, nor a variable of its own. A line that holds the character itself
 * has no value for the word it stands in, whose text is then shown without it.
 */
const MARK = '\uFDD0';

/**
 * An expansion a script holds from the shell around it, by the text the line wrote for it, whose value is not known.
 */
export const leftOver = (text: string) => {
  return String.concat(MARK, text);
};

/**
 * Whether a text holds one that is left over.
 */
export const isMarked: Predicate.Predicate<string> = String.includes(MARK);

/**
 * Whether a word of a script holds an expansion of the shell around it.
 */
export const holdsLeftOver = (word: Word) => {
  return pipe(wordText(word), isMarked);
};

/**
 * A text of a script as the line wrote it.
 */
export const withoutMarks: (text: string) => string = String.replaceAll(MARK, '');
