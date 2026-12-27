import { Array, Option, String } from 'effect';

/**
 * How Chromium logs a response that failed, which the response itself already reports.
 */
const FAILED_RESOURCE = 'Failed to load resource:';

/**
 * How Chromium names a request the page itself gave up on, as a navigation away does: not a problem of the page.
 */
const ABORTED_REQUEST = 'net::ERR_ABORTED';

/**
 * The first status that reports a failure: 4xx and 5xx.
 */
const FIRST_FAILED_STATUS = 400;

/**
 * An error the page threw and did not catch.
 */
export const errorProblem = (message: string) => {
  return `page error: ${message}`;
};

/**
 * A message the page logged to its console, where it is an error that no response reports.
 */
export const consoleProblem = (type: string, text: string) => {
  if (type !== 'error' || String.startsWith(text, FAILED_RESOURCE)) {
    return Option.none<string>();
  }

  return Option.some(`console error: ${text}`);
};

/**
 * A request that got no response, where the page did not give it up itself.
 */
export const requestProblem = (failure: string, method: string, url: string) => {
  if (failure === ABORTED_REQUEST) {
    return Option.none<string>();
  }

  return Option.some(`request failed (${failure}): ${method} ${url}`);
};

/**
 * A response with a 4xx or 5xx status.
 */
export const responseProblem = (status: number, method: string, url: string) => {
  if (status < FIRST_FAILED_STATUS) {
    return Option.none<string>();
  }

  return Option.some(`${status} response: ${method} ${url}`);
};

/**
 * The problems a test reports: those whose text contains none of the ignored texts.
 */
export const reportedProblems = (problems: readonly string[], ignored: readonly string[]) => {
  return Array.differenceWith<string>((problem, text) => {
    return String.includes(problem, text);
  })(problems, ignored);
};
