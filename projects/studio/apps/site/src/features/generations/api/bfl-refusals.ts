import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Function, Option } from 'effect';

/**
 * What each HTTP status of BFL's errors reference (https://docs.bfl.ai/api_integration/errors) means for the person
 * who sent the request, and what they can do about it.
 */
const CAUSES = LookupTable.make({
  '400': 'the request is malformed; check the draft and submit again',
  '402': 'the BFL account has too few credits; add credits at BFL and submit again',
  '403': 'the key has no permission for FLUX 3.1 Image; connect a key with access',
  '422': 'the request has invalid parameters; check the draft and submit again',
  '429': 'the account’s rate limit is reached; wait a moment and submit again',
  '500': 'BFL failed internally; submit again later',
  '503': 'BFL is temporarily unavailable; wait a moment and submit again',
});

/**
 * The cause of a status the errors reference does not list.
 */
const UNLISTED_CAUSE = 'check the connection, credits or request';

/**
 * The statuses with which BFL refuses the key itself: a request repeated with the same key cannot succeed.
 */
const KEY_REFUSALS = [401, 403];

/**
 * The message for a request BFL refused with an HTTP status, naming the cause and what to do.
 */
export const refusalMessage = (status: number) => {
  const cause = Option.getOrElse(CAUSES.lookup(String(status)), Function.constant(UNLISTED_CAUSE));

  return `BFL refused the request (HTTP ${status}): ${cause}.`;
};

/**
 * Whether BFL refused the key itself rather than the request.
 */
export const isKeyRefusal = (status: number) => {
  return Array.contains(KEY_REFUSALS, status);
};
