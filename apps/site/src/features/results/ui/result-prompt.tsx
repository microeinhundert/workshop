import { String } from 'effect';
import type { Handle } from 'remix/component';

import type { PromptDetails } from '#src/features/generations/model/prompt-details.ts';
import { PROMPT_NOTES } from '#src/features/results/model/prompt-notes.ts';
import { type CitationDetails, CitedText } from '#src/features/results/ui/cited-text.tsx';
import { PromptCardSection } from '#src/shared/ui/prompt-card/prompt-card.tsx';

/**
 * Props of {@link ResultPrompt}: the details of the image, with the prompt it was generated from and the reference
 * images and layout rows that prompt cites.
 */
interface ResultPromptProps {
  readonly details: CitationDetails & {
    readonly prompt: PromptDetails;
  };
}

/**
 * The prompt an image was generated from as a section of the details, with every reference image and layout row it
 * cites drawn as a chip; the placeholder of the prompt card when no prompt was saved.
 */
export const ResultPrompt = (handle: Handle<ResultPromptProps>) => {
  return () => {
    const { details } = handle.props;
    const { prompt } = details;
    const note = PROMPT_NOTES[prompt.source];

    if (String.isEmpty(prompt.text)) {
      return <PromptCardSection label="Prompt" note={note} text={prompt.text} />;
    }

    return (
      <PromptCardSection label="Prompt" note={note} text={prompt.text}>
        <CitedText details={details} text={prompt.text} />
      </PromptCardSection>
    );
  };
};
