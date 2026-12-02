import { LookupTable } from '@microeinhundert/effect-kit';

import type { PromptDetails } from '#src/features/generations/model/prompt-details.ts';

/**
 * Explains what the prompt a group shows is to its images; a group without a saved prompt says so.
 */
export const GROUP_PROMPT_NOTES = LookupTable.make<PromptDetails['source'], string>({
  submitted: 'Every image of this group uses this prompt, its references and its resolution.',
  unavailable: 'This group does not include a saved generation prompt.',
});

/**
 * Explains where the shown prompt comes from; a deleted version no longer has one.
 */
export const PROMPT_NOTES = LookupTable.make<PromptDetails['source'], string>({
  submitted: 'The prompt submitted for this version, with Studio’s reference labels and layout instructions.',
  unavailable: 'This version does not include a saved generation prompt.',
});
