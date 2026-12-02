import { Schema } from 'effect';

/**
 * How the fake BFL treats a generation, chosen per test case:
 *
 * - `success`: the job is ready at once and delivers the canned image.
 * - `pending`: the job is accepted and stays pending.
 * - `failed`: the job is accepted and ends in an error.
 * - `moderated`: the job is accepted and its result is moderated.
 * - `insufficient-credits`: the submission is refused for lack of credits.
 * - `invalid-key`: generations succeed; the case is about the designated invalid key, which the fake rejects under
 *   every behaviour.
 */
export const BflBehaviourSchema = Schema.Literals(['success', 'pending', 'failed', 'moderated', 'insufficient-credits', 'invalid-key']);

/**
 * How the fake BFL treats a generation.
 */
export type BflBehaviour = typeof BflBehaviourSchema.Type;

/**
 * The one key the fake BFL rejects; every other key is accepted.
 */
export const INVALID_BFL_KEY = 'invalid-bfl-test-key';
