import { Array } from 'effect';
import type { Handle } from 'remix/component';

import { PROMPT_SEGMENT, promptSegments } from '#src/features/results/model/prompt-segments.ts';
import type { ResultReference } from '#src/features/results/model/result-references.ts';
import { ReferenceChip } from '#src/features/results/ui/reference-chip/reference-chip.tsx';

/**
 * Props of {@link CitedText}: the text, and the reference images its tags may cite.
 */
interface CitedTextProps {
  readonly references: readonly ResultReference[];
  readonly text: string;
}

/**
 * Text with every reference tag it cites drawn as that reference's chip, inline where the tag stands.
 */
export const CitedText = (handle: Handle<CitedTextProps>) => {
  return () => {
    const { references, text } = handle.props;

    return Array.map(promptSegments(text, references), (segment, index) => {
      return PROMPT_SEGMENT.$match(segment, {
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
