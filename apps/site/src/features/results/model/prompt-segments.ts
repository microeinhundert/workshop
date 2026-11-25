import { Array, Data, Option, pipe, String } from 'effect';

import { citedReference, type ResultReference } from '#src/features/results/model/result-references.ts';

/**
 * Splits text around the reference tags it cites, bare (`ref_image_2`) or wrapped in angle brackets
 * (`<ref_image_2>`); the capturing group keeps each tag as a piece of its own.
 */
const CITED_TAG_PATTERN = /(<ref_image_\d+>|ref_image_\d+)/u;

/**
 * The angle brackets a cited tag may be wrapped in.
 */
const TAG_BRACKETS_PATTERN = /^<|>$/gu;

/**
 * One piece of a prompt: plain text, or a reference the text cites by its tag. A plain tagged value, never encoded.
 */
export type PromptSegment = Data.TaggedEnum<{
  readonly Reference: {
    readonly reference: ResultReference;
  };
  readonly Text: {
    readonly text: string;
  };
}>;

/**
 * Constructors and matchers of {@link PromptSegment}.
 */
export const PROMPT_SEGMENT = Data.taggedEnum<PromptSegment>();

/**
 * The segment a piece of a prompt reads as: the reference whose tag it is, or its text when it cites none of them.
 */
const segmentOf = (references: readonly ResultReference[], piece: string): PromptSegment => {
  const tag = String.replaceAll(TAG_BRACKETS_PATTERN, '')(piece);

  return Option.match(citedReference(references, tag), {
    onNone: () => {
      return PROMPT_SEGMENT.Text({
        text: piece,
      });
    },
    onSome: (reference) => {
      return PROMPT_SEGMENT.Reference({
        reference,
      });
    },
  });
};

/**
 * Splits a prompt into text and the references it cites, in reading order: every tag of a given reference, bare or
 * wrapped in angle brackets, becomes that reference, and a tag that names none of them stays text.
 */
export const promptSegments = (text: string, references: readonly ResultReference[]): readonly PromptSegment[] => {
  return pipe(
    String.split(text, CITED_TAG_PATTERN),
    Array.filter(String.isNonEmpty),
    Array.map((piece) => {
      return segmentOf(references, piece);
    }),
  );
};
