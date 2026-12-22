import { Array, pipe, String } from 'effect';

/**
 * A stretch of a sentence: its text, and whether the sentence quotes it as code.
 */
interface InlineCodePart {
  readonly isCode: boolean;
  readonly text: string;
}

/**
 * What a sentence quotes as code: the text between two backticks, as Markdown writes it.
 */
const QUOTED_CODE = /`([^`]+)`/u;

/**
 * A sentence of a project's landing page in parts, its words and what it quotes as code, in order. A backtick that
 * closes nothing stays as it is.
 */
export const inlineCodeParts = (sentence: string): readonly InlineCodePart[] => {
  return pipe(
    sentence,
    // Splitting at a pattern with a group keeps what the group matched, so every second piece is code.
    String.split(QUOTED_CODE),
    Array.flatMap((text, place) => {
      if (String.isEmpty(text)) {
        return [];
      }

      return [
        {
          isCode: place % 2 === 1,
          text,
        },
      ];
    }),
  );
};
