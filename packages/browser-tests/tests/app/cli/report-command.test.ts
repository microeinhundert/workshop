import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { AnswerRecord, provideBuilt } from '@microeinhundert/effect-kit';
import { commandRuns, temporaryDirectory } from '@microeinhundert/test-kit';
import { png } from '@microeinhundert/test-kit/images';
import { Array, Effect, FileSystem, Layer, Option, Path, pipe, String } from 'effect';

import { reportCommand } from '#src/app/cli/report-command.ts';
import { PullRequestComments } from '#src/features/pull-request/api/github-pull-request-comments.ts';
import { REPORT_MARKER } from '#src/features/report/model/report-comment.ts';
import { writeManifest } from '#src/features/results/api/results-folder.ts';
import type { CasesManifest } from '#src/features/results/model/manifest.ts';
import { fakeGitHubCli, REPORTER } from '#tests/helpers/fake-github-cli.ts';
import { toolFailureMessage } from '#tests/helpers/tool-failure.ts';

/**
 * The `report` command line, run on the given arguments.
 */
const report = commandRuns(reportCommand);

/**
 * A run of one passed case with a recording.
 */
const MANIFEST: CasesManifest = {
  cases: [
    {
      explanation: Option.none(),
      id: 'open-library',
      screenshot: Option.none(),
      startPath: '/',
      steps: [
        {
          action: 'Open the library.',
          expected: 'It shows one image.',
        },
      ],
      trace: Option.some('open-library.zip'),
      userStory: 'As a user, I open the library, so that I see my images.',
      verdict: 'passed',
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
    'open-library.zip': 'trace',
  });

  yield* writeManifest(folder, MANIFEST);

  return folder;
});

/**
 * The services the `report` command posts through, on GitHub CLI.
 */
const reportServices = provideBuilt(Layer.mergeAll(AnswerRecord.layer, PullRequestComments.layerNoDeps));

/**
 * Posts the report of a run whose case failed with a screenshot of these bytes:
 * gives the calls about the "Artifacts" tab and the comment.
 */
const reportWithScreenshot = Effect.fnUntraced(function* (screenshot: Uint8Array) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const gh = yield* fakeGitHubCli([]);
  const results = yield* temporaryDirectory({});

  yield* fileSystem.writeFile(path.join(results, 'open-library.png'), screenshot);

  yield* writeManifest(results, {
    ...MANIFEST,
    cases: Array.map(MANIFEST.cases, (result) => {
      return {
        ...result,
        screenshot: Option.some('open-library.png'),
        verdict: 'failed',
      };
    }),
  });

  yield* report(['--results', results, '--pr', '7']).pipe(reportServices, gh.provide);

  const received = yield* gh.calls;

  return {
    artifactCalls: Array.filter(received, String.includes('/artifacts/')),
    comment: yield* gh.comment,
  };
});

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

  it.effect('replaces the report of an earlier run, and names the traces in the workflow artifact', () => {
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

      yield* report(['--results', results, '--pr', '7', '--artifact-url', 'https://github.com/o/r/actions/runs/1/artifacts/2']).pipe(reportServices, gh.provide);

      const received = yield* gh.calls;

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

  it.effect('shows the screenshots of a run in the pull request, and says so in the report', () => {
    return Effect.gen(function* () {
      const picture = png({
        height: 2,
        width: 2,
      });

      const { artifactCalls, comment } = yield* reportWithScreenshot(picture);

      assert.deepStrictEqual(artifactCalls, ['api --method PUT --header X-GitHub-Api-Version: 2026-03-10 repos/{owner}/{repo}/pulls/7/artifacts/browser-tests --silent --input -']);
      assert.include(comment, 'in the "Artifacts" tab of this pull request');
    });
  });

  it.effect('posts the report without the screenshots where one is no picture', () => {
    return Effect.gen(function* () {
      const { artifactCalls, comment } = yield* reportWithScreenshot(new TextEncoder().encode('GH_TOKEN=secret'));

      assert.deepStrictEqual(artifactCalls, []);
      assert.include(comment, REPORT_MARKER);
      assert.notInclude(comment, '**Screenshot:**');
    });
  });

  it.effect('removes the screenshots of an earlier run where this one has none', () => {
    return Effect.gen(function* () {
      const gh = yield* fakeGitHubCli([]);
      const results = yield* resultsFolder();

      yield* report(['--results', results, '--pr', '7']).pipe(reportServices, gh.provide);

      const received = yield* gh.calls;

      assert.include(received, 'api --method DELETE --header X-GitHub-Api-Version: 2026-03-10 repos/{owner}/{repo}/pulls/7/artifacts/browser-tests --silent');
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

      assert.include(message, 'report could not finish');
    });
  });
});
