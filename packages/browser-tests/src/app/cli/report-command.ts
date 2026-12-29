import { answering, ToolFailed } from '@microeinhundert/effect-kit';
import { Console, Effect, FileSystem, Option, Path } from 'effect';
import { Command, Flag } from 'effect/cli';

import { resultsFlag } from '#src/app/cli/results-flag.ts';
import { PositiveIntSchema } from '#src/features/config/model/browser-tests-options.ts';
import { upsertComment } from '#src/features/pull-request/lib/comment-upsert.ts';
import { showScreenshots } from '#src/features/report/lib/case-screenshots.ts';
import { REPORT_MARKER, reportComment } from '#src/features/report/model/report-comment.ts';
import { readManifest } from '#src/features/results/api/results-folder.ts';
import type { Manifest } from '#src/features/results/model/manifest.ts';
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
 * Shows the screenshots of a run in the pull request, and posts the report as its
 * one browser-tests comment; both take the place of an earlier run's.
 */
const postToPullRequest = Effect.fnUntraced(function* (manifest: Manifest, { artifactUrl, pr: pullRequest, results }: ReportRequest) {
  if (Option.isNone(pullRequest)) {
    return yield* ToolFailed.make({
      message: 'Name the pull request to comment on with --pr, or a local file to write the report to with --out.',
      output: '',
    });
  }

  const hasScreenshots = yield* showScreenshots(pullRequest.value, results, manifest);

  const body = reportComment(manifest, {
    artifactUrl,
    hasScreenshots,
  });

  yield* upsertComment(pullRequest.value, REPORT_MARKER, body);
  yield* Console.log(`Report posted to pull request #${pullRequest.value}`);
});

/**
 * Turns the results folder into the report and writes it to `--out` or posts it to `--pr`.
 */
const report = Effect.fnUntraced(function* (request: ReportRequest) {
  const path = yield* Path.Path;
  const manifest = yield* readManifest(path.resolve(request.results));

  if (Option.isSome(request.out)) {
    const body = reportComment(manifest, {
      artifactUrl: request.artifactUrl,
      hasScreenshots: false,
    });

    return yield* writeLocally(path.resolve(request.out.value), body);
  }

  return yield* postToPullRequest(manifest, request);
});

/**
 * `report --pr <n>`: turns a results folder that `run` wrote into the pull request's one browser-tests
 * comment, replacing the earlier one its account wrote, and shows its screenshots in the "Artifacts"
 * tab; `--out <file>` writes it to a file and contacts no one. It runs no code of the pull request, so
 * a workflow can give it the token that writes comments and keep that token from `run`.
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
).pipe(Command.withDescription('Post the results of a run as one comment on a pull request, with the screenshots in its "Artifacts" tab, or write them to a file'));
