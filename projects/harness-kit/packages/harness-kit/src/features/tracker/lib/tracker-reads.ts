import { Console, Effect, Option, pipe, Schema, String } from 'effect';

import { issueReport } from '#src/features/tracker/model/issue-report.ts';
import { trackerCallFailed } from '#src/features/tracker/model/tracker-command-failures.ts';
import { Tracker } from '#src/features/tracker/model/tracker.ts';
import { ExternalUnsupported } from '#src/shared/model/protocol-failures.ts';

/**
 * `tracker count QUERY`: prints how many issues match the query, which goes to the tracker as given; a query the
 * tracker refuses fails with its reason and a pointer to the query.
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
 * Whether a tracker call failed because the tracker does not answer its operation.
 */
const isUnsupported = Schema.is(ExternalUnsupported);

/**
 * What to do about a failed read of the issue of the given key.
 */
const checkTheKey = (key: string) => {
  return `Check the key ${key}, and that the account the tracker acts as can see the issue.`;
};

/**
 * The comments of the issue of the given key, oldest first; a tracker that does not answer `get_comments` fails with
 * the advice to show the issue without them.
 */
const issueComments = Effect.fn('issueComments')(function* (key: string) {
  const tracker = yield* Tracker;

  const read = yield* Effect.mapError(
    tracker.getComments({
      key,
    }),
    (failure) => {
      return trackerCallFailed(failure, isUnsupported(failure) ? 'This tracker cannot read comments; show the issue without --comments.' : checkTheKey(key));
    },
  );

  return read.comments;
});

/**
 * `tracker show KEY [--comments]`: prints the issue as Markdown, a heading, its field table and its description, and
 * with `comments` its comments; an issue the tracker cannot give fails with its reason, naming the key and how to check
 * it.
 */
export const printIssue = Effect.fn('printIssue')(function* (key: string, withComments: boolean) {
  const tracker = yield* Tracker;

  const shown = yield* Effect.all(
    {
      comments: withComments ? Effect.asSome(issueComments(key)) : Effect.succeedNone,
      issue: Effect.mapError(
        tracker.getIssue({
          fields: [],
          key,
        }),
        (failure) => {
          return trackerCallFailed(failure, checkTheKey(key));
        },
      ),
      url: issueUrl(key),
    },
    {
      concurrency: 'unbounded',
    },
  );

  yield* Console.log(issueReport(shown.issue, shown.url, shown.comments));
});
