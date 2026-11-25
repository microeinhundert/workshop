import { Array, Data, Option, pipe, String } from 'effect';

import type { PromptLayoutRow } from '#src/features/drafts/model/flux-prompt-layout.ts';
import { citedReference, type ResultReference } from '#src/features/results/model/result-references.ts';

/**
 * Splits text around the tags it may cite: any lowercase identifier in angle brackets (`<ref_image_2>`,
 * `<person_1>`) and a bare reference tag (`ref_image_2`); the capturing group keeps each tag as a piece of its own.
 */
const CITED_TAG_PATTERN = /(<[a-z][a-z0-9_]*>|ref_image_\d+)/u;

/**
 * The angle brackets a cited tag may be wrapped in.
 */
const TAG_BRACKETS_PATTERN = /^<|>$/gu;

/**
 * What a prompt may cite by tag: the reference images by their tags and the rows of its layout by their ids.
 */
export interface PromptCitations {
  readonly layout: readonly PromptLayoutRow[];
  readonly references: readonly ResultReference[];
}

/**
 * One piece of a prompt: plain text, a reference image the text cites by its tag, or a layout row it cites by its id.
 * A plain tagged value, never encoded.
 */
export type PromptSegment = Data.TaggedEnum<{
  readonly Box: {
    readonly row: PromptLayoutRow;
  };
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
 * The layout row whose id a tag names, or none.
 */
const citedRow = (layout: readonly PromptLayoutRow[], tag: string) => {
  return Array.findFirst(layout, (row) => {
    return row.id === tag;
  });
};

/**
 * The segment a cited tag reads as: the reference whose tag it is, else the layout row whose id it is.
 */
const citedSegment = ({ layout, references }: PromptCitations, tag: string): Option.Option<PromptSegment> => {
  const reference = Option.map(citedReference(references, tag), (cited) => {
    return PROMPT_SEGMENT.Reference({
      reference: cited,
    });
  });

  return Option.orElse(reference, () => {
    return Option.map(citedRow(layout, tag), (row) => {
      return PROMPT_SEGMENT.Box({
        row,
      });
    });
  });
};

/**
 * The segment a piece of a prompt reads as: what its tag cites, or its text when it cites nothing.
 */
const segmentOf = (citations: PromptCitations, piece: string): PromptSegment => {
  const tag = String.replaceAll(TAG_BRACKETS_PATTERN, '')(piece);

  return Option.getOrElse(citedSegment(citations, tag), () => {
    return PROMPT_SEGMENT.Text({
      text: piece,
    });
  });
};

/**
 * Splits a prompt into text and what it cites, in reading order: every tag of a reference image, bare or wrapped in
 * angle brackets, becomes that reference, every `<id>` of a layout row becomes that row, and a tag that names neither
 * stays text.
 */
export const promptSegments = (text: string, citations: PromptCitations): readonly PromptSegment[] => {
  return pipe(
    String.split(text, CITED_TAG_PATTERN),
    Array.filter(String.isNonEmpty),
    Array.map((piece) => {
      return segmentOf(citations, piece);
    }),
  );
};
