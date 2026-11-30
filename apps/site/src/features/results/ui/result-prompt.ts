import type { Html } from '@effect/ui/html';
import { LookupTable } from '@studio/effect-kit';
import { String } from 'effect';

import type { PromptDetails } from '#src/features/generations/model/prompt-details.ts';
import { scopedId } from '#src/features/results/model/details-scope.ts';
import type { PROMPT_NOTES } from '#src/features/results/model/prompt-notes.ts';
import { type CitationDetails, CitedText } from '#src/features/results/ui/cited-text.ts';
import { PromptCardSection } from '#src/shared/ui/prompt-card/prompt-card.ts';

/**
 * Props of {@link ResultPrompt}: the details with the prompt and the reference images and layout rows that prompt
 * cites, whether they are stand-ins while the details load, the label of the section, the note on where the prompt
 * comes from by its source, and the scope the section stands in, if any.
 */
export interface ResultPromptProps {
  readonly details: CitationDetails & {
    readonly prompt: PromptDetails;
  };
  readonly isPlaceholder: boolean;
  readonly label: string;
  readonly notes: typeof PROMPT_NOTES;
  readonly scope: string | undefined;
}

/**
 * Options of {@link ResultPrompt}: its `props`.
 */
export interface ResultPromptOptions {
  readonly props: ResultPromptProps;
}

/**
 * The prompt an image, or every image of a group, was generated from as a section of its details, with every
 * reference image and layout row it cites drawn as a chip; the placeholder of the prompt card when no prompt was
 * saved.
 */
export const ResultPrompt = <Msg>(h: Html.H<Msg>, options: ResultPromptOptions) => {
  const { details, isPlaceholder, label, notes, scope } = options.props;

  const { prompt } = details;

  const section = {
    isPlaceholder,
    label,
    labelledBy: scopedId(scope, 'prompt-title'),
    note: LookupTable.get(notes, prompt.source),
    text: prompt.text,
  };

  if (String.isEmpty(prompt.text)) {
    return PromptCardSection(h, {
      props: section,
    });
  }

  return PromptCardSection(h, {
    content: CitedText(h, {
      props: {
        details,
        place: 'prompt',
        scope,
        text: prompt.text,
      },
    }),
    props: section,
  });
};
