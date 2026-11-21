import type { Record } from 'effect';

import type { PromptDetails } from '#src/features/generations/model/prompt-details.ts';

/**
 * Explains where the shown prompt comes from; a deleted version no longer has one.
 */
export const PROMPT_NOTES: Record.ReadonlyRecord<PromptDetails['source'], string> = {
  submitted: 'The exact prompt submitted for this version, including Studio’s reference labels and layout instructions.',
  unavailable: 'This version does not include a saved generation prompt.',
};
