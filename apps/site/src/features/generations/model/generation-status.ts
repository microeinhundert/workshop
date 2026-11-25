import { Schema } from 'effect';

import { ProviderStatusSchema } from '#src/features/generations/model/provider-outcome.ts';

/**
 * Lifecycle of a generation: the provider statuses plus the states Studio itself assigns while submitting,
 * after an uncertain or rejected submission and after deletion.
 */
export const GenerationStatusSchema = Schema.Literals([...ProviderStatusSchema.literals, 'Submitting', 'Unknown', 'Rejected', 'Deleted']);

/**
 * Whether a status shows a finished generation whose result is stored.
 */
export const isGenerationReady = Schema.is(Schema.Literal('Ready'));

/**
 * Whether a status shows a generation that ended without an image and with a known outcome: the provider failed,
 * moderated or lost it, or Studio could not submit it.
 */
export const isGenerationFailed = Schema.is(Schema.Literals(['Error', 'Failed', 'Content Moderated', 'Request Moderated', 'Task not found', 'Rejected']));

/**
 * Whether a status can still progress on its own, without a new paid submission.
 */
export const isGenerationPending = Schema.is(Schema.Literals(['Pending', 'Reasoning', 'Generating']));
