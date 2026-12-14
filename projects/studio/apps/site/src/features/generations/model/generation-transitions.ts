import { LookupTable } from '@microeinhundert/effect-kit';
import { Array } from 'effect';

import { type GenerationRecord, isSingleGeneration } from '#src/features/generations/model/generation-record.ts';
import { GenerationStatusSchema } from '#src/features/generations/model/generation-status.ts';
import { GroupStatusSchema } from '#src/features/generations/model/group-status.ts';
import { ProviderStatusSchema } from '#src/features/generations/model/provider-outcome.ts';

/**
 * Status of an individual generation.
 */
type GenerationStatus = typeof GenerationStatusSchema.Type;

/**
 * What may follow a submission in flight: BFL accepted it, it was rejected or never sent, its outcome was lost, or
 * it was deleted.
 */
const AFTER_SUBMITTING: readonly GenerationStatus[] = ['Pending', 'Rejected', 'Unknown', 'Deleted'];

/**
 * What may follow a job BFL is running: every status BFL reports, the rejection of a result that expired before it
 * was fetched, and a deletion.
 */
const AFTER_RUNNING: readonly GenerationStatus[] = [...ProviderStatusSchema.literals, 'Rejected', 'Deleted'];

/**
 * What may follow a generation that ended, with its image, without one or with an outcome nobody knows: only its
 * deletion.
 */
const AFTER_ENDED: readonly GenerationStatus[] = ['Deleted'];

/**
 * The one transition table of a generation: the statuses a save may put in place of each stored status. A deletion
 * is final, and so is every end but for a deletion, so a late poll, a late download or a late submission outcome
 * never replaces a finished, failed or deleted generation.
 */
const TRANSITIONS = LookupTable.make<GenerationStatus, readonly GenerationStatus[]>({
  'Content Moderated': AFTER_ENDED,
  Deleted: [],
  Error: AFTER_ENDED,
  Failed: AFTER_ENDED,
  Generating: AFTER_RUNNING,
  Pending: AFTER_RUNNING,
  Ready: AFTER_ENDED,
  Reasoning: AFTER_RUNNING,
  Rejected: AFTER_ENDED,
  'Request Moderated': AFTER_ENDED,
  Submitting: AFTER_SUBMITTING,
  'Task not found': AFTER_ENDED,
  Unknown: AFTER_ENDED,
});

/**
 * The statuses of a group that was not deleted. A group's summary and its deletion may be saved over each of them,
 * and nothing over a deleted group.
 */
const LIVE_GROUP_STATUSES = Array.filter(GroupStatusSchema.literals, (status) => {
  return status !== 'Deleted';
});

/**
 * The stored statuses a generation with the given status may be saved over, read from the transition table.
 */
export const statusesBefore = (next: GenerationStatus): readonly GenerationStatus[] => {
  return Array.filter(GenerationStatusSchema.literals, (stored) => {
    return Array.contains(TRANSITIONS.get(stored), next);
  });
};

/**
 * The stored statuses a record may be saved over: a generation's by the transition table, a group's every status
 * but a deletion. A save over any other stored status is refused.
 */
export const predecessorsOf = (record: GenerationRecord): readonly GenerationRecord['status'][] => {
  if (isSingleGeneration(record)) {
    return statusesBefore(record.status);
  }

  return LIVE_GROUP_STATUSES;
};
