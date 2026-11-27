import { type Record, String, Struct } from 'effect';
import type { Handle } from 'remix/component';

import type { PromptDetails } from '#src/features/generations/model/prompt-details.ts';
import { scopedId } from '#src/features/results/model/details-scope.ts';
import { type CitationDetails, CitedText } from '#src/features/results/ui/cited-text.remix.tsx';
import { PromptCardSection } from '#src/shared/ui/prompt-card/prompt-card.remix.tsx';

/**
 * Props of {@link ResultPrompt}: the details with the prompt and the reference images and layout rows that prompt
 * cites, the label of the section, the note on where the prompt comes from by its source, and the scope the section
 * stands in, if any.
 */
interface ResultPromptProps {
  readonly details: CitationDetails & {
    readonly prompt: PromptDetails;
  };
  readonly label: string;
  readonly notes: Record.ReadonlyRecord<PromptDetails['source'], string>;
  readonly scope?: string;
}

/**
 * The prompt an image, or every image of a group, was generated from as a section of its details, with every
 * reference image and layout row it cites drawn as a chip; the placeholder of the prompt card when no prompt was
 * saved.
 */
export const ResultPrompt = (handle: Handle<ResultPromptProps>) => {
  return () => {
    const { details, label, notes, scope } = handle.props;
    const { prompt } = details;
    const note = notes[prompt.source];
    const titleId = scopedId(scope, 'prompt-title');

    if (String.isEmpty(prompt.text)) {
      return <PromptCardSection label={label} note={note} text={prompt.text} titleId={titleId} />;
    }

    return (
      <PromptCardSection label={label} note={note} text={prompt.text} titleId={titleId}>
        <CitedText details={details} text={prompt.text} {...Struct.pick(handle.props, ['scope'])} />
      </PromptCardSection>
    );
  };
};
