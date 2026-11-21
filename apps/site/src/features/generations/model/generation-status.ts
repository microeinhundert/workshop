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
 * Whether a status can still progress on its own, without a new paid submission.
 */
export const isGenerationPending = Schema.is(Schema.Literals(['Pending', 'Reasoning', 'Generating']));
