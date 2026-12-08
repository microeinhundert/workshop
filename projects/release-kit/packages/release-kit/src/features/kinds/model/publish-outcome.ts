import { Schema } from 'effect';

/**
 * What a target's `Publish` step left on its platform: the version `staged` for approval, already `published`, or
 * `refused`, never staged because it was rejected (its tag kept, or its rejection recorded).
 */
export const PublishOutcomeSchema = Schema.Literals(['published', 'refused', 'staged']);

/**
 * A publish outcome.
 */
export type PublishOutcome = typeof PublishOutcomeSchema.Type;
