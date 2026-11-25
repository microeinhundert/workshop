import { splitPromptLayout } from '#src/features/drafts/model/flux-prompt-layout.ts';
import type { PromptDetails } from '#src/features/generations/model/prompt-details.ts';

/**
 * The prompt of a generation as its detail page shows it: the prompt's text without the layout line it ends with, and
 * the layout rows of that line on their own, none when the prompt carries no layout.
 */
export const resultPrompt = (details: PromptDetails) => {
  const { layout, text } = splitPromptLayout(details.text);

  return {
    layout,
    prompt: {
      ...details,
      text,
    },
  };
};
