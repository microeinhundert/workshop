import { Duration } from 'effect';

/**
 * Time limit for building a submission request (reading its reference images); the record is claimed meanwhile, and
 * nothing has been sent when it runs out.
 */
export const REQUEST_BUILD_TIMEOUT = Duration.seconds(10);

/**
 * Time limit for sending a submission to BFL; after it the outcome is uncertain.
 */
export const SUBMISSION_DEADLINE = Duration.seconds(30);

/**
 * The time the writes around a submission (its claim, its record, its outcome) are given beyond its two time limits.
 */
const WRITE_MARGIN = Duration.seconds(20);

/**
 * How long a generation may stay `Submitting`: the request is built and BFL answers or times out within the two time
 * limits above, so a submission older than this lost its outcome.
 */
export const SUBMISSION_GRACE = Duration.sum(Duration.sum(REQUEST_BUILD_TIMEOUT, SUBMISSION_DEADLINE), WRITE_MARGIN);

/**
 * How long a claim holds a draft while no record of the claiming generation exists yet. A submission writes its record
 * right after its claim, so a claim still without one after this long was abandoned.
 */
export const CLAIM_GRACE = SUBMISSION_GRACE;

/**
 * How long ago work may have started and still be running: a submission is paid for and recorded within
 * `SUBMISSION_GRACE`, so a user erases their data only once nothing they own is younger than five times that.
 */
export const ERASURE_GRACE = Duration.times(SUBMISSION_GRACE, 5);
