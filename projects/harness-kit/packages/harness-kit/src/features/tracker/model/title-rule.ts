import { Array, Option, pipe, Predicate, String } from 'effect';

import type { TitleRule } from '#src/features/tracker/model/tracker-settings.ts';

/**
 * A letter or a digit in any script: a word without one, such as an emoji, leads a title as its prefix.
 */
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;

/**
 * Whitespace between the words of a title.
 */
const WORD_BREAK = /\s+/u;

/**
 * Whether a title's first word is an emoji prefix: it has no letter and no digit.
 */
const isEmojiPrefix = Predicate.not((word: string) => {
  return LETTER_OR_DIGIT.test(word);
});

/**
 * How many words follow a title's leading emoji; none when the title does not start with one, since only an emoji-led
 * title is counted.
 */
const wordsAfterEmoji = (title: string) => {
  const words = pipe(title, String.trim, String.split(WORD_BREAK), Array.filter(String.isNonEmpty));

  return Array.head(words).pipe(
    Option.filter(isEmojiPrefix),
    Option.map(() => {
      return words.length - 1;
    }),
  );
};

/**
 * What a title breaks of the given rule, as the message `tracker create` refuses it with; none when it keeps the rule.
 */
export const titleRuleViolation = (rule: TitleRule, title: string) => {
  return wordsAfterEmoji(title).pipe(
    Option.filter((count) => {
      return count > rule.emojiPrefixMaxWords;
    }),
    Option.map((count) => {
      return `The title has ${count} words after its leading emoji, and the configured title rule allows ${rule.emojiPrefixMaxWords}: shorten it to ${rule.emojiPrefixMaxWords} words or fewer after the emoji.`;
    }),
  );
};
