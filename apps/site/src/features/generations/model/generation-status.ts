import { type Record, Schema } from 'effect';

import { ProviderStatusSchema } from '#src/features/generations/model/provider-outcome.ts';

/**
 * Lifecycle of a generation: the provider statuses plus the states Studio itself assigns while submitting,
 * after an uncertain or rejected submission and after deletion.
 */
export const GenerationStatusSchema = Schema.Literals([...ProviderStatusSchema.literals, 'Submitting', 'Unknown', 'Rejected', 'Deleted']);

/**
 * What a status means for a generation: still progressing, finished with its image, ended without one, of unknown
 * outcome or deleted.
 */
export type GenerationPhase = 'active' | 'deleted' | 'failed' | 'ready' | 'unknown';

/**
 * The one classification of every status. A submission in flight is still progressing; a poll records one whose
 * outcome was never saved as `Unknown` (`Generation.abandoned`).
 */
const PHASES: Record.ReadonlyRecord<typeof GenerationStatusSchema.Type, GenerationPhase> = {
  'Content Moderated': 'failed',
  Deleted: 'deleted',
  Error: 'failed',
  Failed: 'failed',
  Generating: 'active',
  Pending: 'active',
  Ready: 'ready',
  Reasoning: 'active',
  Rejected: 'failed',
  'Request Moderated': 'failed',
  Submitting: 'active',
  'Task not found': 'failed',
  Unknown: 'unknown',
};

/**
 * The phase a status belongs to.
 */
export const generationPhase = (status: typeof GenerationStatusSchema.Type): GenerationPhase => {
  return PHASES[status];
};

/**
 * Whether a text, as a view carries it, is a generation status.
 */
const isGenerationStatus = Schema.is(GenerationStatusSchema);

/**
 * Whether a status, as a view carries it, belongs to a phase.
 */
const isInPhase = (phase: GenerationPhase) => {
  return (status: string) => {
    return isGenerationStatus(status) && generationPhase(status) === phase;
  };
};

/**
 * Whether a status shows a finished generation whose result is stored.
 */
export const isGenerationReady = isInPhase('ready');

/**
 * Whether a status shows a generation that ended without an image and with a known outcome: the provider failed,
 * moderated or lost it, or Studio could not submit it.
 */
export const isGenerationFailed = isInPhase('failed');

/**
 * Whether a status can still progress on its own, without a new paid submission.
 */
export const isGenerationPending = isInPhase('active');
