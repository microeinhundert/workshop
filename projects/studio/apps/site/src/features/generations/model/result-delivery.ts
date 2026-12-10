import { Duration } from 'effect';

/**
 * How long BFL documents a finished result's delivery URL as valid (about ten minutes).
 */
const DELIVERY_WINDOW = Duration.minutes(10);

/**
 * The margin added to the delivery window. A generation's age counts from its creation, which precedes the finish of
 * the image (BFL may queue it first), and the delivery host's clock and storage may disagree with ours for a moment, so
 * a refusal is read as an expiry only well after the window.
 */
const EXPIRY_MARGIN = Duration.minutes(5);

/**
 * The age of a generation beyond which a refused result download means its delivery expired: a refusal of a younger
 * generation may be transient (clock skew, storage not yet consistent) and the download is tried again by the next
 * poll.
 */
export const RESULT_EXPIRY_AGE = Duration.sum(DELIVERY_WINDOW, EXPIRY_MARGIN);

/**
 * Whether a generation of the given age is old enough for a refused download to prove its delivery expired.
 */
export const isDeliveryExpired = (age: Duration.Duration) => {
  return Duration.isGreaterThan(age, RESULT_EXPIRY_AGE);
};
