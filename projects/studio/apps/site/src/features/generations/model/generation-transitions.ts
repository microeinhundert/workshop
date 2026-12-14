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
 * What may follow a generation that ended with its image or with an outcome nobody knows: only its deletion.
 */
const AFTER_ENDED: readonly GenerationStatus[] = ['Deleted'];

/**
 * What may follow a generation that ended without an image: its deletion, and the result of a download that was in
 * flight when another check recorded the failure. A paid image that arrived is kept; no check starts on a failed
 * generation (`refreshFromProvider`), so nothing but such a download saves `Ready` over a failure.
 */
const AFTER_FAILED: readonly GenerationStatus[] = ['Ready', 'Deleted'];

/**
 * The one transition table of a generation: the statuses a save may put in place of each stored status. A deletion
 * is final and so is a result, but for its deletion, so a late poll, a late download or a late submission outcome
 * never replaces a finished or deleted generation; a failure gives way only to a deletion or to the result a download
 * in flight brought.
 */
const TRANSITIONS = LookupTable.make<GenerationStatus, readonly GenerationStatus[]>({
  'Content Moderated': AFTER_FAILED,
  Deleted: [],
  Error: AFTER_FAILED,
  Failed: AFTER_FAILED,
  Generating: AFTER_RUNNING,
  Pending: AFTER_RUNNING,
  Ready: AFTER_ENDED,
  Reasoning: AFTER_RUNNING,
  Rejected: AFTER_FAILED,
  'Request Moderated': AFTER_FAILED,
  Submitting: AFTER_SUBMITTING,
  'Task not found': AFTER_FAILED,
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
