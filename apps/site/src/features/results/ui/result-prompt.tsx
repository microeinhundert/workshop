import { String } from 'effect';
import type { Handle } from 'remix/component';

import type { PromptDetails } from '#src/features/generations/model/prompt-details.ts';
import { PROMPT_NOTES } from '#src/features/results/model/prompt-notes.ts';
import type { ResultReference } from '#src/features/results/model/result-references.ts';
import { CitedText } from '#src/features/results/ui/cited-text.tsx';
import { PromptCardSection } from '#src/shared/ui/prompt-card/prompt-card.tsx';

/**
 * Props of {@link ResultPrompt}: the prompt the image was generated from and the reference images it cites.
 */
interface ResultPromptProps {
  readonly prompt: PromptDetails;
  readonly references: readonly ResultReference[];
}

/**
 * The prompt an image was generated from as a section of the details, with every reference tag it cites drawn as that
 * reference's chip; the placeholder of the prompt card when no prompt was saved.
 */
export const ResultPrompt = (handle: Handle<ResultPromptProps>) => {
  return () => {
    const { prompt, references } = handle.props;
    const note = PROMPT_NOTES[prompt.source];

    if (String.isEmpty(prompt.text)) {
      return <PromptCardSection label="Prompt" note={note} text={prompt.text} />;
    }

    return (
      <PromptCardSection label="Prompt" note={note} text={prompt.text}>
        <CitedText references={references} text={prompt.text} />
      </PromptCardSection>
    );
  };
};
