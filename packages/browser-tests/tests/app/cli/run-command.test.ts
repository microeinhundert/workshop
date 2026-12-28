import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { AnswerRecord, unindent } from '@microeinhundert/effect-kit';
import { commandRuns } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, FileSystem, Function, Layer, Match, Option, Path, pipe, Schema, String } from 'effect';

import { runCommand } from '#src/app/cli/run-command.ts';
import { Claude, type ClaudeTask } from '#src/features/claude/api/claude.ts';
import { PullRequests } from '#src/features/pull-request/api/github-pull-requests.ts';
import { readManifest } from '#src/features/results/api/results-folder.ts';
import { CaseSpecs } from '#src/features/run/api/spec-run.ts';
import { fixtureSite } from '#tests/fixtures/fixture-site.ts';
import { caseSpecsStub, PASSED } from '#tests/helpers/case-specs-stub.ts';
import { checkoutHead, claudeAnswering, documentationPullRequest, pullRequestsOf } from '#tests/helpers/pull-request-stubs.ts';
import { toolFailureMessage } from '#tests/helpers/tool-failure.ts';

/**
 * The `run` command line, run on the given arguments.
 */
const run = commandRuns(runCommand);

/**
 * How long the run against the fixture site may take: four Playwright runs, each starting the fixture site and
 * Chromium.
 */
const FIXTURE_RUN_TIMEOUT = Duration.minutes(3);

/**
 * The spec of the home page's case that looks for a heading the page does not have: the spec is at fault.
 */
const WRONG_HEADING_SPEC = unindent`
  import { expect } from '@playwright/test';
  import { browserTest } from '@microeinhundert/browser-tests';

  browserTest('reads the heading', async ({ page, visit }) => {
    await visit('/');
    await expect(page.getByRole('heading', { name: 'Dirty' })).toBeVisible({ timeout: 1000 });
  });
`;

/**
 * The repaired spec of the home page's case, which passes.
 */
const HOME_SPEC = pipe(WRONG_HEADING_SPEC, String.replace("name: 'Dirty'", "name: 'Clean'"));

/**
 * The spec of the case of the page that throws: right about the page, which fails it on its own.
 */
const THROWS_SPEC = unindent`
  import { expect } from '@playwright/test';
  import { browserTest } from '@microeinhundert/browser-tests';

  browserTest('reads the heading', async ({ page, visit }) => {
    await visit('/throws');
    await expect(page.getByRole('heading', { name: 'Throws' })).toBeVisible();
  });
`;

/**
 * The two cases Claude plans for the fixture site.
 */
const PLAN_ANSWER = {
  cases: [
    {
      id: 'home-heading',
      startPath: '/',
      steps: [
        {
          action: 'Open the home page.',
          expected: 'It shows the heading "Clean".',
        },
      ],
      userStory: 'As a visitor, I read the home page heading.',
    },
    {
      id: 'throws-heading',
      startPath: '/throws',
      steps: [
        {
          action: 'Open the page that throws.',
          expected: 'It shows the heading "Throws" and reports no error.',
        },
      ],
      userStory: 'As a visitor, I read the heading of a page without errors.',
    },
  ],
};

/**
 * What Claude answers a task of the run: the plan, each case's first spec, and its judgement of each failed run. The
 * home page's first spec is wrong and repaired; the page that throws is the site's fault.
 */
const scriptedAnswer = (task: ClaudeTask<unknown>): Schema.Json => {
  const isHome = pipe(task.prompt, String.includes('"home-heading"'));

  return Match.value(task.prompt).pipe(
    Match.when(String.startsWith('Plan the browser tests'), Function.constant(PLAN_ANSWER)),
    Match.when(String.startsWith('Write the spec'), () => {
      if (isHome) {
        return {
          spec: WRONG_HEADING_SPEC,
        };
      }

      return {
        spec: THROWS_SPEC,
      };
    }),
    Match.orElse(() => {
      if (isHome) {
        return {
          explanation: 'The home page heading reads "Clean", not "Dirty".',
          fault: 'spec',
          spec: HOME_SPEC,
        };
      }

      return {
        explanation: 'The page throws "fixture failure" as it loads.',
        fault: 'app',
      };
    }),
  );
};

/**
 * Claude answering every task of the run from {@link scriptedAnswer}, decoded through the task's own schema.
 */
const SCRIPTED_CLAUDE = Claude.of({
  runTask: Effect.fnUntraced(function* <Answer>(task: ClaudeTask<Answer>) {
    return yield* Effect.orDie(Schema.decodeUnknownEffect(task.answer)(scriptedAnswer(task)));
  }),
});

/**
 * A fresh results folder that does not exist yet, in a scoped temporary folder.
 */
const freshResults = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const scratch = yield* fileSystem.makeTempDirectoryScoped();

  return path.join(scratch, 'results');
});

layer(Layer.merge(AnswerRecord.layer, CaseSpecs.layerNoDeps).pipe(Layer.provideMerge(NodeServices.layer)))('Run command', (it) => {
  it.effect(
    'runs the planned cases against the site, repairing a wrong spec and blaming the site for a page that throws',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const site = yield* fixtureSite;
        const head = yield* checkoutHead;
        const results = yield* freshResults;

        yield* run([site.url, '--pr', '7', '--start', site.start, '--results', results]).pipe(Effect.provideService(PullRequests, pullRequestsOf(documentationPullRequest(head))), Effect.provideService(Claude, SCRIPTED_CLAUDE));

        const manifest = yield* readManifest(results);
        const files = yield* fileSystem.readDirectory(results);

        if (manifest.kind !== 'cases') {
          return assert.fail(`The run wrote a ${manifest.kind} manifest, not its cases.`);
        }

        const { cases } = manifest;

        assert.deepStrictEqual(
          Array.map(cases, ({ id, verdict }) => {
            return `${verdict}: ${id}`;
          }),
          ['passed: home-heading', 'failed: throws-heading'],
        );
        assert.deepStrictEqual(cases[1]?.explanation, Option.some('The page throws "fixture failure" as it loads.'));
        assert.includeMembers(files, ['home-heading.zip', 'throws-heading.zip', 'manifest.json']);

        const leftovers = yield* fileSystem.readDirectory(path.join(import.meta.dirname, '..', '..', '..', 'generated-specs'));

        assert.notInclude(leftovers, path.basename(results));
      });
    },
    {
      timeout: Duration.toMillis(FIXTURE_RUN_TIMEOUT),
    },
  );

  it.effect("writes Claude's finding that a pull request has nothing to test, without running a spec", () => {
    return Effect.gen(function* () {
      const head = yield* checkoutHead;
      const results = yield* freshResults;

      yield* run(['http://localhost:8787', '--pr', '7', '--results', results]).pipe(
        Effect.provideService(PullRequests, pullRequestsOf(documentationPullRequest(head))),
        Effect.provideService(
          Claude,
          claudeAnswering({
            nothingToTest: 'Only the README changes.',
          }),
        ),
        Effect.provideService(
          CaseSpecs,
          caseSpecsStub(() => {
            throw new Error('a spec ran for a pull request with nothing to test');
          }),
        ),
      );

      const manifest = yield* readManifest(results);

      assert.deepStrictEqual(manifest, {
        kind: 'nothing-to-test',
        reason: 'Only the README changes.',
      });
    });
  });

  it.effect('refuses to plan a pull request the checkout is not at', () => {
    return Effect.gen(function* () {
      const results = yield* freshResults;

      const message = yield* toolFailureMessage(
        run(['http://localhost:8787', '--pr', '7', '--results', results]).pipe(
          Effect.provideService(PullRequests, pullRequestsOf(documentationPullRequest('0000000'))),
          Effect.provideService(Claude, claudeAnswering({})),
          Effect.provideService(
            CaseSpecs,
            caseSpecsStub(() => {
              return PASSED;
            }),
          ),
        ),
      );

      assert.include(message, "not at pull request #7's head 0000000; check it out first (gh pr checkout 7).");
    });
  });

  it.effect('refuses a results folder no run wrote, and leaves it as it is', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const results = yield* fileSystem.makeTempDirectoryScoped();

      yield* fileSystem.writeFileString(path.join(results, 'notes.txt'), 'mine');

      const message = yield* toolFailureMessage(
        run(['http://localhost:8787', '--pr', '7', '--results', results]).pipe(
          Effect.provideService(PullRequests, pullRequestsOf(documentationPullRequest('0000000'))),
          Effect.provideService(Claude, claudeAnswering({})),
          Effect.provideService(
            CaseSpecs,
            caseSpecsStub(() => {
              return PASSED;
            }),
          ),
        ),
      );

      const kept = yield* fileSystem.readDirectory(results);

      assert.include(message, 'holds files but no');
      assert.deepStrictEqual(kept, ['notes.txt']);
    });
  });
});
