import { Console, Effect, FileSystem, Option, Path } from 'effect';
import { Command, Flag } from 'effect/cli';

import { pullRequestFlag } from '#src/app/cli/planning-flags.ts';
import { resultsFlag } from '#src/app/cli/results-flag.ts';
import { upsertComment } from '#src/features/pull-request/api/pull-request-comments.ts';
import { placeVideos } from '#src/features/report/lib/report-videos.ts';
import { REPORT_MARKER, reportComment } from '#src/features/report/model/report-comment.ts';
import { readManifest } from '#src/features/results/api/results-folder.ts';
import { ToolFailed } from '#src/shared/model/tool-failures.ts';

/**
 * What `report` is started with: the results folder, then either the pull request to comment on or the local file
 * to render to, and the URL of the run's artifact for recordings that are not played inline.
 */
interface ReportCommandOptions {
  readonly artifactUrl: Option.Option<string>;
  readonly out: Option.Option<string>;
  readonly pr: Option.Option<number>;
  readonly results: string;
}

/**
 * Writes the rendered report to a local file.
 */
const writeLocally = Effect.fnUntraced(
  function* (file: string, body: string) {
    const fileSystem = yield* FileSystem.FileSystem;

    yield* fileSystem.writeFileString(file, body);
    yield* Console.log(`Report written to ${file}`);
  },
  Effect.catchTag('PlatformError', (cause) => {
    return Effect.fail(
      ToolFailed.make({
        message: `Could not write the report: ${cause.message}`,
        output: '',
      }),
    );
  }),
);

/**
 * Posts the report as the pull request's one browser-tests comment.
 */
const postToPullRequest = Effect.fnUntraced(function* (pullRequest: Option.Option<number>, body: string) {
  if (Option.isNone(pullRequest)) {
    return yield* ToolFailed.make({
      message: 'Name the pull request to comment on with --pr, or a local file to render to with --out.',
      output: '',
    });
  }

  yield* upsertComment(pullRequest.value, REPORT_MARKER, body);

  return yield* Console.log(`Report posted to pull request #${pullRequest.value}`);
});

/**
 * Turns a results folder into the report. With `--out` it is written to that file and GitHub is not contacted;
 * otherwise it becomes the pull request's comment, replacing the one of an earlier run.
 */
const report = Effect.fn('report')(function* ({ artifactUrl, out, pr, results }: ReportCommandOptions) {
  const path = yield* Path.Path;
  const folder = path.resolve(results);
  const manifest = yield* readManifest(folder);

  const placements = yield* placeVideos(manifest, {
    artifactUrl,
    folder,
    shouldUpload: Option.isNone(out),
  });

  const body = reportComment(manifest, placements);

  if (Option.isSome(out)) {
    return yield* writeLocally(path.resolve(out.value), body);
  }

  return yield* postToPullRequest(pr, body);
});

/**
 * `report`: turns a results folder into one sticky comment on a pull request, or into a local file.
 */
export const reportCommand = Command.make(
  'report',
  {
    artifactUrl: Flag.String('artifact-url').pipe(Flag.withDescription('URL of the workflow artifact that holds the results, linked for recordings that are not played inline'), Flag.optional),
    out: Flag.String('out').pipe(Flag.withDescription('Render the report to this file instead of posting it; makes no GitHub calls'), Flag.optional),
    pr: Flag.optional(pullRequestFlag),
    results: resultsFlag('Folder the run command wrote'),
  },
  report,
).pipe(Command.withDescription('Post the results of a run as one comment on a pull request, or render them to a file'));
