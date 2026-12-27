import { Array, Option, pipe, String } from 'effect';

import type { FailureClass } from '#src/shared/model/failure-class.ts';

/**
 * The error code npm printed, from its `npm error code E…` line or the `"code"` of the JSON it prints under `--json`.
 */
export const npmErrorCode = (output: string): Option.Option<string> => {
  return pipe(output, String.match(/(?:npm (?:error|ERR!) code |"code":\s*")(E[A-Z0-9_]+)/u), Option.flatMap(Array.get(1)));
};

/**
 * The npm codes of a registry or network that cannot answer now.
 */
const TRANSIENT_NPM_CODES = ['E429', 'EAI_AGAIN', 'ECONNREFUSED', 'ECONNRESET', 'ENOTFOUND', 'ETIMEDOUT'];

/**
 * The class of an npm command that failed with a code: a registry server error (`E5xx`), 429 or a network that cannot
 * reach the registry is transient; any other code, or none, needs a person.
 */
export const npmCodeClass = (code: Option.Option<string>): FailureClass => {
  const transient = Option.exists(code, (given) => {
    return /^E5\d\d$/u.test(given) || Array.contains(TRANSIENT_NPM_CODES, given);
  });

  if (transient) {
    return 'transient';
  }

  return 'actionable';
};
