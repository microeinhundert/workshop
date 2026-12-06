import type { Html } from '@effect/ui/html';
import { Array } from 'effect';

import { PROMPT_SEGMENT, type PromptCitations, promptSegments } from '#src/features/results/model/prompt-segments.ts';
import { LayoutChip } from '#src/features/results/ui/layout-chip/layout-chip.ts';
import { ReferenceChip } from '#src/features/results/ui/reference-chip/reference-chip.ts';
import type { Dimensions } from '#src/shared/model/images.ts';

/**
 * What a text of a generation's details may cite, with the dimensions of the generated image its layout boxes land
 * in.
 */
export interface CitationDetails extends Dimensions, PromptCitations {}

/**
 * Props of {@link CitedText}: the text, the details whose references and layout rows its tags may cite, the scope of
 * the layout section its row chips link into, if the section stands in one, and the place the text stands in, which
 * keys the thumbnails of its reference chips apart from every other preview of the details.
 */
export interface CitedTextProps {
  readonly details: CitationDetails;
  readonly place: string;
  readonly scope: string | undefined;
  readonly text: string;
}

/**
 * Options of {@link CitedText}.
 */
export interface CitedTextOptions {
  /**
   * The props of the cited text.
   */
  readonly props: CitedTextProps;
}

/**
 * Text with every tag it cites drawn inline where the tag stands: a reference image as its chip, a layout row as its
 * numbered chip that links to the row.
 */
export const CitedText = <Msg>(h: Html.H<Msg>, options: CitedTextOptions) => {
  const { details, place, scope, text } = options.props;

  return Array.map(promptSegments(text, details), (segment, index) => {
    return PROMPT_SEGMENT.$match(segment, {
      Box: ({ numbered }) => {
        return LayoutChip(h, {
          props: {
            numbered,
            scope,
          },
        });
      },
      Reference: ({ reference }) => {
        return ReferenceChip(h, {
          props: {
            key: `${place}-${index}`,
            reference,
          },
        });
      },
      Text: (piece) => {
        return piece.text;
      },
    });
  });
};
