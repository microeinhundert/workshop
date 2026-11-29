import { Effect } from 'effect';

import type { CaseAuthor } from '#src/features/authoring/model/case-author.ts';

/**
 * The author of a hand-written case: its spec is the given file, and a failed run of a reviewed spec counts against
 * the app, in Playwright's own words.
 */
export const fixedAuthor = (spec: string): CaseAuthor => {
  return {
    firstSpec: Effect.succeed(spec),
    judge: (_spec, _outcome, failure) => {
      return Effect.succeed({
        explanation: failure,
        fault: 'app',
      });
    },
  };
};
