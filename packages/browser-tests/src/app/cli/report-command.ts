import { answering, ToolFailed } from '@microeinhundert/effect-kit';
import { Console, Effect, FileSystem, Option, Path } from 'effect';
import { Command, Flag } from 'effect/cli';

import { resultsFlag } from '#src/app/cli/results-flag.ts';
import { PositiveIntSchema } from '#src/features/config/model/browser-tests-options.ts';
import { upsertComment } from '#src/features/pull-request/api/pull-request-comments.ts';
import { REPORT_MARKER, reportComment } from '#src/features/report/model/report-comment.ts';
import { readManifest } from '#src/features/results/api/results-folder.ts';
import { commandFailed } from '#src/shared/model/command-failed.ts';

/**
 * What `report` is asked for: the results folder, the artifact its traces are in, and where the report goes.
 */
interface ReportRequest {
  readonly artifactUrl: Option.Option<string>;
  readonly out: Option.Option<string>;
  readonly pr: Option.Option<number>;
  readonly results: string;
}

/**
 * Writes the report into a local file, contacting no one.
 */
const writeLocally = Effect.fnUntraced(function* (file: string, body: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem.writeFileString(file, body);
  yield* Console.log(`Report written to ${file}`);
});

/**
 * Posts the report as the pull request's one browser-tests comment, replacing an earlier one.
 */
const postToPullRequest = Effect.fnUntraced(function* (pullRequest: Option.Option<number>, body: string) {
  if (Option.isNone(pullRequest)) {
    return yield* ToolFailed.make({
      message: 'Name the pull request to comment on with --pr, or a local file to write the report to with --out.',
      output: '',
    });
  }

  yield* upsertComment(pullRequest.value, REPORT_MARKER, body);
  yield* Console.log(`Report posted to pull request #${pullRequest.value}`);
});

/**
 * Turns the results folder into the report and writes it to `--out` or posts it to `--pr`.
 */
const report = Effect.fnUntraced(function* ({ artifactUrl, out, pr, results }: ReportRequest) {
  const path = yield* Path.Path;
  const manifest = yield* readManifest(path.resolve(results));
  const body = reportComment(manifest, artifactUrl);

  if (Option.isSome(out)) {
    return yield* writeLocally(path.resolve(out.value), body);
  }

  return yield* postToPullRequest(pr, body);
});

/**
 * `report --pr <n>`: turns a results folder that `run` wrote into the pull request's one browser-tests comment,
 * replacing the earlier one its account wrote; `--out <file>` writes it to a file and contacts no one. It runs no
 * code of the pull request, so a workflow can give it the token that writes comments and keep that token from `run`.
 */
export const reportCommand = Command.make(
  'report',
  {
    artifactUrl: Flag.String('artifact-url').pipe(Flag.optional, Flag.withDescription('The URL of the workflow artifact that holds the results, linked for the traces')),
    out: Flag.String('out').pipe(Flag.optional, Flag.withDescription('Write the report to this file instead of posting it; contacts no one')),
    pr: Flag.Int('pr').pipe(Flag.withSchema(PositiveIntSchema), Flag.optional, Flag.withDescription('The number of the pull request to comment on')),
    results: resultsFlag('The folder `run` wrote'),
  },
  Effect.fn('reportCommand')(report, Effect.catchTag('PlatformError', commandFailed('report')), answering),
).pipe(Command.withDescription('Post the results of a run as one comment on a pull request, or write them to a file'));
