import { decodeJson } from '@microeinhundert/test-kit';
import { Array, Duration, type Effect, Function, Option } from 'effect';

import { gitHubIssues } from '#src/features/github/api/github-issues-tracker.ts';
import { Tracker } from '#src/features/tracker/model/tracker.ts';
import { type GhCall, ghJson, runOnScriptedGh } from '#tests/helpers/scripted-gh.ts';

/**
 * The GitHub Issues tracker of a stand-in repository, with one labelled status.
 */
export const TRACKER = gitHubIssues({
  host: Option.none(),
  mcpWriteTools: [],
  repository: 'acme/app',
  statuses: [
    {
      category: 'in_progress',
      labels: ['in review'],
      name: 'In Review',
      state: 'open',
    },
  ],
  timeout: Duration.seconds(5),
});

/**
 * An issue as GitHub's REST API answers for it.
 */
export const REST_ISSUE = {
  html_url: 'https://github.com/acme/app/issues/12',
  id: 9012,
  labels: [
    {
      name: 'bug',
    },
  ],
  number: 12,
  state: 'open',
};

/**
 * A `gh` that answers every call with the stand-in issue, as GitHub answers a read, a create or an update of it.
 */
export const answerWithIssue = (_call: GhCall) => {
  return ghJson(REST_ISSUE);
};

/**
 * Runs an effect with the stand-in tracker on a `gh` that answers every call with the stand-in issue.
 */
export const withTracker = <Success, Failure>(use: (tracker: Tracker['Service']) => Effect.Effect<Success, Failure>) => {
  return runOnScriptedGh(answerWithIssue, TRACKER, Tracker.use(use));
};

/**
 * The JSON body the call of the given index sent on standard input.
 */
export const bodyOf = (calls: readonly GhCall[], index: number) => {
  return Array.get(calls, index).pipe(
    Option.map((call) => {
      return call.stdin;
    }),
    Option.getOrElse(Function.constant('null')),
    decodeJson,
  );
};
