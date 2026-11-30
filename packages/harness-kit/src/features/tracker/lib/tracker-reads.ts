import { Console, Effect, Option, pipe, String } from 'effect';

import { issueReport } from '#src/features/tracker/model/issue-report.ts';
import { trackerCallFailed } from '#src/features/tracker/model/tracker-command-failures.ts';
import { Tracker } from '#src/features/tracker/model/tracker.ts';

/**
 * `tracker count QUERY`: prints how many issues match the query, which goes to the tracker as given; a query the tracker
 * refuses fails with its reason and a pointer to the query.
 */
export const printCount = Effect.fn('printCount')(function* (query: string) {
  const tracker = yield* Tracker;

  const counted = yield* Effect.mapError(
    tracker.count({
      query,
    }),
    (failure) => {
      return trackerCallFailed(failure, `Check the query, which goes to the tracker as given: ${query}`);
    },
  );

  yield* Console.log(`${counted.count}`);
});

/**
 * The URL of the issue with the given key, from the template the tracker's `capabilities` give; none when the tracker
 * cannot tell, since the report only leaves its URL row out then.
 */
const issueUrl = Effect.fn('issueUrl')(function* (key: string) {
  const tracker = yield* Tracker;

  const capabilities = yield* Effect.option(tracker.capabilities({}));

  return capabilities.pipe(
    Option.map((answered) => {
      return pipe(answered.issueUrlTemplate, String.replaceAll('{key}', key));
    }),
  );
});

/**
 * `tracker show KEY`: prints the issue as Markdown, a heading, its field table and its description; an issue the
 * tracker cannot give fails with its reason, naming the key and how to check it.
 */
export const printIssue = Effect.fn('printIssue')(function* (key: string) {
  const tracker = yield* Tracker;

  const shown = yield* Effect.all(
    {
      issue: Effect.mapError(
        tracker.getIssue({
          fields: [],
          key,
        }),
        (failure) => {
          return trackerCallFailed(failure, `Check the key ${key}, and that the account the tracker acts as can see the issue.`);
        },
      ),
      url: issueUrl(key),
    },
    {
      concurrency: 'unbounded',
    },
  );

  yield* Console.log(issueReport(shown.issue, shown.url));
});
