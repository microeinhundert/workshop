import { LookupTable } from '@microeinhundert/effect-kit';
import { DateTime, Duration, Schema } from 'effect';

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
export const GenerationPhaseSchema = Schema.Literals(['active', 'deleted', 'failed', 'ready', 'unknown']);

/**
 * What a status means for a generation.
 */
export type GenerationPhase = typeof GenerationPhaseSchema.Type;

/**
 * The one classification of every status. A submission in flight is still progressing; one whose outcome was never
 * saved stands at `Unknown` once it outlives the longest a submission takes (`standingStatus`).
 */
const PHASES = LookupTable.make<typeof GenerationStatusSchema.Type, GenerationPhase>({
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
});

/**
 * How long a generation may stay `Submitting`: BFL answers or times out within 30 seconds.
 */
const SUBMISSION_GRACE = Duration.minutes(1);

/**
 * A generation's stored status and when it was created, which together give the status it stands at.
 */
interface DatedStatus {
  readonly created: DateTime.Utc;
  readonly status: typeof GenerationStatusSchema.Type;
}

/**
 * Whether a submission begun at a time has outlived, by another time, the longest a submission takes, so its outcome
 * was lost.
 */
export const isSubmissionLost = (created: DateTime.Utc, now: DateTime.Utc) => {
  return !Duration.isLessThan(DateTime.distance(created, now), SUBMISSION_GRACE);
};

/**
 * The status a generation stands at at a time: its stored status, except that one still `Submitting` after the
 * longest a submission takes lost its outcome and stands at `Unknown`.
 */
export const standingStatus = ({ created, status }: DatedStatus, now: DateTime.Utc): typeof GenerationStatusSchema.Type => {
  if (status === 'Submitting' && isSubmissionLost(created, now)) {
    return 'Unknown';
  }

  return status;
};

/**
 * The phase a status belongs to.
 */
export const generationPhase = (status: typeof GenerationStatusSchema.Type): GenerationPhase => {
  return PHASES.get(status);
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
