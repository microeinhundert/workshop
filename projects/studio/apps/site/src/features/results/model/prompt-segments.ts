import { Array, Data, Filter, Function, Number, Option, pipe, Result, String } from 'effect';

import type { SubmittedLayoutRow } from '#src/features/drafts/model/submitted-layout-row.ts';
import { type NumberedLayoutRow, numberedRow } from '#src/features/results/model/layout-marks.ts';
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
 * The zero-based position a reference tag cites, as in the `0` of `ref_image_0`.
 */
const REFERENCE_POSITION_PATTERN = /^ref_image_(\d+)$/u;

/**
 * The names of the two primary images, which hold the first two positions.
 */
const PRIMARY_NAMES = ['Scene', 'Person'];

/**
 * The name a tag is read by while no reference or layout row is known to cite: Scene and Person for the first two
 * images, `Image <n>` for another, and the bare id of a layout row.
 */
const tagName = (tag: string): string => {
  const bare = pipe(tag, String.replaceAll(TAG_BRACKETS_PATTERN, ''));

  return pipe(
    bare,
    String.match(REFERENCE_POSITION_PATTERN),
    Option.flatMapNullishOr((match) => {
      return match[1];
    }),
    Option.flatMap(Number.parse),
    Option.match({
      onNone: Function.constant(bare),
      onSome: (position) => {
        return Option.getOrElse(Array.get(PRIMARY_NAMES, position), () => {
          return `Image ${position + 1}`;
        });
      },
    }),
  );
};

/**
 * A prompt with every tag it may cite written as the name its chip carries, for a prompt shown before any reference
 * or layout row is loaded to cite.
 */
export const namedTags = (text: string): string => {
  const pieces = Array.map(String.split(text, CITED_TAG_PATTERN), (piece, index) => {
    if (index % 2 === 0) {
      return piece;
    }

    return tagName(piece);
  });

  return Array.join(pieces, '');
};

/**
 * What a prompt may cite by tag: the reference images by their tags and the rows of its layout by their ids.
 */
export interface PromptCitations {
  readonly layout: readonly SubmittedLayoutRow[];
  readonly references: readonly ResultReference[];
}

/**
 * One piece of a prompt: plain text, a reference image the text cites by its tag, or a layout row it cites by its id,
 * numbered like the layout section draws it. A plain tagged value, never encoded.
 */
type PromptSegment = Data.TaggedEnum<{
  readonly Box: {
    readonly numbered: NumberedLayoutRow;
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
 * The segment a cited tag reads as: the reference whose tag it is, else the layout row whose id it is.
 */
const citedSegment = ({ layout, references }: PromptCitations, tag: string): Option.Option<PromptSegment> => {
  const reference = Option.map(citedReference(references, tag), (cited) => {
    return PROMPT_SEGMENT.Reference({
      reference: cited,
    });
  });

  return Option.orElse(reference, () => {
    return Option.map(numberedRow(layout, tag), (numbered) => {
      return PROMPT_SEGMENT.Box({
        numbered,
      });
    });
  });
};

/**
 * The segment a piece of a prompt reads as: what its tag cites, or its text when it cites nothing.
 */
const segmentOf = (citations: PromptCitations, piece: string): PromptSegment => {
  const tag = pipe(piece, String.replaceAll(TAG_BRACKETS_PATTERN, ''));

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
  return Array.filterMap(String.split(text, CITED_TAG_PATTERN), (piece) => {
    return pipe(
      piece,
      Filter.fromPredicate(String.isNonEmpty),
      Result.map((cited) => {
        return segmentOf(citations, cited);
      }),
    );
  });
};
