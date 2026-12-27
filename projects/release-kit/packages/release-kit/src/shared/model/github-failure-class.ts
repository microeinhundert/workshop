import { Option } from 'effect';

import type { FailureClass } from '#src/shared/model/failure-class.ts';

/**
 * The class of a GitHub answer that is not a success: a server error, 429 or a 403 of a spent rate limit
 * (`x-ratelimit-remaining: 0`) is transient; any other refusal (401, 403, 404, 422) needs a person.
 */
export const gitHubStatusClass = (status: number, rateLimitRemaining: Option.Option<string>): FailureClass => {
  if (status >= 500 || status === 429) {
    return 'transient';
  }

  if (status === 403 && Option.contains(rateLimitRemaining, '0')) {
    return 'transient';
  }

  return 'actionable';
};
