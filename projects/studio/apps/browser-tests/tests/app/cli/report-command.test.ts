import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, FileSystem, Layer, Option, Path, pipe, String } from 'effect';
import { Command } from 'effect/cli';

import { reportCommand } from '#src/app/cli/report-command.ts';
import { PullRequestComments } from '#src/features/pull-request/api/pull-request-comments.ts';
import { VideoUploads } from '#src/features/report/api/video-uploads.ts';
import { REPORT_MARKER } from '#src/features/report/model/report-comment.ts';
import { writeManifest } from '#src/features/results/api/results-folder.ts';
import type { Manifest } from '#src/features/results/model/manifest.ts';
import { fakeGitHubCli, REPORTER } from '#tests/helpers/fake-github-cli.ts';
import { toolFailureMessage } from '#tests/helpers/tool-failure.ts';

/**
 * The `report` command line, run on the given arguments.
 */
const report = Command.runWith(reportCommand, {
  version: '0.0.0',
});

/**
 * A run of one passed case with a recording.
 */
const MANIFEST: Manifest = {
  cases: [
    {
      explanation: Option.none(),
      id: 'open-library',
      screenshot: Option.none(),
      seededState: 'One completed generation.',
      steps: [
        {
          action: 'Open the library.',
          expected: 'It shows one image.',
        },
      ],
      userStory: 'As a user, I open the library, so that I see my images.',
      usesOneOffBuilder: false,
      verdict: 'passed',
      video: Option.some('open-library.mp4'),
    },
  ],
  kind: 'cases',
  notTested: [],
};

/**
 * A results folder a run wrote, with the recording of its case.
 */
const resultsFolder = Effect.fnUntraced(function* () {
  const folder = yield* temporaryDirectory({
    'open-library.mp4': 'mp4',
  });

  yield* writeManifest(folder, MANIFEST);

  return folder;
});

/**
 * The services the `report` command posts through, on GitHub CLI.
 */
const reportServices = Effect.fnUntraced(function* <Success, Failure, Requirements>(effect: Effect.Effect<Success, Failure, Requirements>) {
  const services = yield* Layer.build(Layer.mergeAll(PullRequestComments.layerNoDeps, VideoUploads.layerNoDeps));

  return yield* Effect.provideContext(effect, services);
}, Effect.scoped);

layer(NodeServices.layer)('Report command', (it) => {
  it.effect('renders the report to a local file without calling GitHub', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const gh = yield* fakeGitHubCli([]);
      const results = yield* resultsFolder();
      const file = path.join(results, 'report.md');

      yield* report(['--results', results, '--out', file]).pipe(reportServices, gh.provide);

      const body = yield* fileSystem.readFileString(file);
      const received = yield* gh.calls;

      assert.isTrue(pipe(body, String.startsWith(REPORT_MARKER)));
      assert.deepStrictEqual(received, []);
    });
  });

  it.effect('uploads the recordings and replaces the report of an earlier run', () => {
    return Effect.gen(function* () {
      const gh = yield* fakeGitHubCli([
        {
          body: `${REPORT_MARKER}\nAn earlier run.`,
          id: 5,
          user: {
            login: REPORTER,
          },
        },
      ]);

      const results = yield* resultsFolder();

      yield* report(['--results', results, '--pr', '7']).pipe(reportServices, gh.provide);

      const received = yield* gh.calls;

      assert.isTrue(
        Array.some(received, (call) => {
          return pipe(call, String.includes('uploads.github.com'));
        }),
      );
      assert.isTrue(
        Array.some(received, (call) => {
          return pipe(call, String.startsWith('api --method PATCH repos/{owner}/{repo}/issues/comments/5 '));
        }),
      );
    });
  });

  it.effect('adds a report to a pull request with none yet', () => {
    return Effect.gen(function* () {
      const gh = yield* fakeGitHubCli([]);
      const results = yield* resultsFolder();

      yield* report(['--results', results, '--pr', '7']).pipe(reportServices, gh.provide);

      const received = yield* gh.calls;

      assert.isTrue(
        Array.some(received, (call) => {
          return pipe(call, String.startsWith('api --method POST repos/{owner}/{repo}/issues/7/comments '));
        }),
      );
    });
  });

  it.effect('fails without a pull request to comment on or a file to render to', () => {
    return Effect.gen(function* () {
      const results = yield* resultsFolder();

      const message = yield* toolFailureMessage(report(['--results', results]).pipe(reportServices));

      assert.include(message, 'Name the pull request to comment on with --pr');
    });
  });

  it.effect('fails with a report it could not write', () => {
    return Effect.gen(function* () {
      const results = yield* resultsFolder();

      const message = yield* toolFailureMessage(report(['--results', results, '--out', '/no/such/folder/report.md']).pipe(reportServices));

      assert.include(message, 'Could not write the report');
    });
  });
});
