import { PROCESS_GRACE, ToolFailed, unfinishedReport } from '@microeinhundert/effect-kit';
import { ghRun } from '@microeinhundert/git';
import { Array, Duration, Effect, Schema, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { BlockerSchema, OpenIssueSchema, PullRequestSchema } from '#src/features/tracker/model/tracker-records.ts';

/**
 * How long GitHub's command line may take for one list, every page of it.
 */
const DEADLINE = Duration.minutes(1);

/**
 * A list of GitHub's REST API: its path below the repository, and the `jq` filter that gives what is read of each
 * entry. `jq` reads a field GitHub no longer sends as `null`, which would make a list short without a word, so
 * each filter goes through `entriesWith`.
 */
interface RestList {
  readonly filter: string;
  readonly path: string;
}

/**
 * The start of a filter: the entries of a list, failing on one without the fields.
 */
const entriesWith = (...fields: readonly string[]) => {
  const checks = Array.map(fields, (field) => {
    return `has("${field}")`;
  });

  return `.[] | if ${Array.join(checks, ' and ')} then . else error("GitHub left out one of ${Array.join(fields, ', ')}") end`;
};

/**
 * What GitHub's command line prints of every page of a list: one entry a line. Fails with `ToolFailed` where it does
 * not run to its end or answers with an error.
 */
const printedList = Effect.fnUntraced(function* (repository: string, { filter, path }: RestList) {
  const { exitCode, stderr, stdout } = yield* ghRun(
    {
      args: ['api', '--paginate', `repos/${repository}/${path}`, '--jq', filter],
    },
    {
      deadline: DEADLINE,
      grace: PROCESS_GRACE,
    },
  ).pipe(
    Effect.mapError(({ reason }) => {
      return ToolFailed.make(unfinishedReport('gh', reason));
    }),
  );

  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* ToolFailed.make({
      message: `GitHub could not be read, so nothing is known of its issues: gh failed with exit code ${exitCode}.`,
      output: stderr,
    });
  }

  return Array.filter(String.split(stdout, '\n'), String.isNonEmpty);
});

/**
 * Reads every entry of a list as the schema has it. Fails with `ToolFailed` where GitHub cannot be read, or prints
 * what the schema does not take.
 */
const listOf = <Entry extends Schema.Decoder<unknown>>(entry: Entry) => {
  const decode = Schema.decodeEffect(Schema.Array(Schema.fromJsonString(entry)));

  return Effect.fnUntraced(function* (repository: string, list: RestList) {
    const lines = yield* printedList(repository, list);

    return yield* decode(lines).pipe(
      Effect.mapError(({ message }) => {
        return ToolFailed.make({
          message: `GitHub answered ${list.path} in a form this command does not read, so nothing is known of its issues.`,
          output: message,
        });
      }),
    );
  });
};

/**
 * Reads issues.
 */
const readIssues = listOf(OpenIssueSchema);

/**
 * Reads pull requests.
 */
const readPullRequests = listOf(PullRequestSchema);

/**
 * Reads the issues another one waits for.
 */
const readBlockers = listOf(BlockerSchema);

/**
 * The open issues of a repository (`owner/name`). GitHub lists pull requests among them, which are left out.
 */
export const openIssues = (repository: string) => {
  return readIssues(repository, {
    filter: `${entriesWith('body', 'state_reason')} | select(.pull_request | not) | {
      blockers: {all: .issue_dependencies_summary.total_blocked_by, open: .issue_dependencies_summary.blocked_by},
      body: (.body // ""),
      changedAt: .updated_at,
      isReopened: (.state_reason == "reopened"),
      number,
      title
    }`,
    path: 'issues?state=open&per_page=100',
  });
};

/**
 * The pull requests of a repository that are open or were merged into `main`. A bot's are left out: it quotes the
 * notes of other projects, whose issues have numbers of their own.
 */
export const livePullRequests = (repository: string) => {
  return readPullRequests(repository, {
    filter: `${entriesWith('base', 'body', 'merged_at', 'state', 'user')} | select(.user.type != "Bot") | select(.state == "open" or (.merged_at != null and .base.ref == "main")) | {
      body: (.body // ""),
      mergedAt: .merged_at,
      number
    }`,
    path: 'pulls?state=all&per_page=100',
  });
};

/**
 * The issues that the issue of the number was made to wait for, open and closed.
 */
export const blockersOf = (repository: string, issue: number) => {
  return readBlockers(repository, {
    filter: `${entriesWith('body', 'state', 'state_reason')} | {body: (.body // ""), isDropped: (.state_reason == "not_planned"), isOpen: (.state == "open"), number}`,
    path: `issues/${issue}/dependencies/blocked_by?per_page=100`,
  });
};
