import { Array, Struct } from 'effect';
import type { Handle } from 'remix/component';

import { PROMPT_SEGMENT, type PromptCitations, promptSegments } from '#src/features/results/model/prompt-segments.ts';
import { LayoutChip } from '#src/features/results/ui/layout-chip/layout-chip.remix.tsx';
import { ReferenceChip } from '#src/features/results/ui/reference-chip/reference-chip.remix.tsx';
import type { Dimensions } from '#src/shared/model/images.ts';

/**
 * What a text of a generation's details may cite, with the dimensions of the generated image its layout boxes land
 * in.
 */
export interface CitationDetails extends Dimensions, PromptCitations {}

/**
 * Props of {@link CitedText}: the text, the details whose references and layout rows its tags may cite, and the
 * scope of the layout section its row chips link into, if the section stands in one.
 */
interface CitedTextProps {
  readonly details: CitationDetails;
  readonly scope?: string;
  readonly text: string;
}

/**
 * Text with every tag it cites drawn inline where the tag stands: a reference image as its chip, a layout row as its
 * numbered chip that links to the row.
 */
export const CitedText = (handle: Handle<CitedTextProps>) => {
  return () => {
    const { details, text } = handle.props;

    return Array.map(promptSegments(text, details), (segment, index) => {
      return PROMPT_SEGMENT.$match(segment, {
        Box: ({ numbered }) => {
          return <LayoutChip key={index} numbered={numbered} {...Struct.pick(handle.props, ['scope'])} />;
        },
        Reference: ({ reference }) => {
          return <ReferenceChip key={index} reference={reference} />;
        },
        Text: (piece) => {
          return piece.text;
        },
      });
    });
  };
};
