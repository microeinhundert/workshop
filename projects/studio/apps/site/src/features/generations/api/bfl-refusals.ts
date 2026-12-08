import { LookupTable } from '@microeinhundert/effect-kit';
import { Function, Option } from 'effect';

/**
 * What each HTTP status of BFL's errors reference (https://docs.bfl.ai/api_integration/errors) means for the person
 * who sent the request, and what they can do about it.
 */
const CAUSES = LookupTable.make({
  '400': 'the request is malformed; check the draft and submit again',
  '401': 'BFL did not accept the key; connect a valid key',
  '402': 'the BFL account has too few credits; add credits at BFL',
  '403': 'the key has no permission for FLUX 3.1 Image; connect a key with access',
  '408': 'BFL timed out waiting for the request; try again in a moment',
  '422': 'the request has invalid parameters; check the draft and submit again',
  '429': 'the account’s rate limit is reached; try again in a moment',
  '500': 'BFL failed internally; try again later',
  '502': 'BFL’s gateway got no valid answer; try again in a moment',
  '503': 'BFL is temporarily unavailable; try again in a moment',
  '504': 'BFL’s gateway timed out; try again in a moment',
});

/**
 * The cause of a status the errors reference does not list.
 */
const UNLISTED_CAUSE = 'check the connection, credits or request';

/**
 * The message for a request BFL refused with an HTTP status, naming the cause and what to do.
 */
export const refusalMessage = (status: number) => {
  const cause = Option.getOrElse(CAUSES.lookup(String(status)), Function.constant(UNLISTED_CAUSE));

  return `BFL refused the request (HTTP ${status}): ${cause}.`;
};
