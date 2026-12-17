import { answering } from '@microeinhundert/effect-kit';
import { Array, Console, DateTime, Duration, Effect, Match, Path, pipe } from 'effect';
import { Command, Flag } from 'effect/cli';

import { planningFlags, planningOptions } from '#src/app/cli/planning-flags.ts';
import { resultsFlag } from '#src/app/cli/results-flag.ts';
import { type SpecWorkspace, specWorkspace } from '#src/features/authoring/api/spec-workspace.ts';
import { claudeAuthor } from '#src/features/authoring/lib/claude-author.ts';
import { type CheckRequest, withHeaders, withStart } from '#src/features/check/model/check-run.ts';
import { type BrowserTestsOptions, PositiveIntSchema } from '#src/features/config/model/browser-tests-options.ts';
import { type PlanningOptions, planPullRequest } from '#src/features/plan/lib/planner.ts';
import type { CasesPlan, Plan, PlannedCase } from '#src/features/plan/model/plan.ts';
import { checkPullRequestCheckout } from '#src/features/pull-request/api/pull-request-checkout.ts';
import { PullRequests } from '#src/features/pull-request/api/pull-requests.ts';
import { prepareResultsFolder, writeManifest } from '#src/features/results/api/results-folder.ts';
import type { CasesManifest, Manifest } from '#src/features/results/model/manifest.ts';
import { runCases, timeLeft } from '#src/features/run/lib/plan-run.ts';
import { commandFailed, ToolFailed } from '#src/shared/model/tool-failures.ts';

/**
 * How long a whole run may take, planning included, where `--time-limit` names no other number of minutes.
 */
const DEFAULT_TIME_LIMIT = Duration.minutes(20);

/**
 * What `run` works with besides its planning: the pull request, the browser options of its specs, the results folder
 * and its time limit.
 */
interface RunRequest {
  readonly browser: BrowserTestsOptions;
  readonly planning: PlanningOptions;
  readonly pr: number;
  readonly results: string;
  readonly timeLimitMinutes: number;
}

/**
 * The browser options of a run's specs from its flags: the URL, the ignored page problems, the headers and the command
 * that serves the URL, resolved against the working directory.
 */
const browserOptions = ({ headers, ignoredProblems, readyUrl, start, url }: Pick<CheckRequest, 'headers' | 'ignoredProblems' | 'readyUrl' | 'start' | 'url'>, workingDirectory: string): BrowserTestsOptions => {
  return pipe(
    {
      ignoredProblems,
      url,
    },
    withHeaders({
      headers,
    }),
    withStart(
      {
        readyUrl,
        start,
      },
      workingDirectory,
    ),
  );
};

/**
 * The plan of a run: the pull request, read through GitHub, must be the checkout's code before Claude plans it.
 */
const planOf = Effect.fnUntraced(function* ({ planning, pr }: RunRequest) {
  const pullRequests = yield* PullRequests;
  const pullRequest = yield* Effect.flatMap(pullRequests.read(pr), checkPullRequestCheckout);

  return yield* planPullRequest(pullRequest, planning);
});

/**
 * Plans within the run's time; a planning that is not done by the deadline fails the run.
 */
const planWithin = Effect.fnUntraced(function* (request: RunRequest, deadline: DateTime.Utc) {
  const left = yield* timeLeft(deadline);

  return yield* Effect.timeoutOrElse(planOf(request), {
    duration: left,
    orElse: () => {
      return Effect.fail(
        ToolFailed.make({
          message: `Planning did not finish within the time limit of ${request.timeLimitMinutes} minutes.`,
          output: '',
        }),
      );
    },
  });
});

/**
 * Claude as the author of each case's spec, writing into the run's workspace.
 */
const authorOf = ({ planning }: RunRequest, workspace: SpecWorkspace) => {
  return (planned: PlannedCase) => {
    return claudeAuthor({
      context: planning.context,
      model: planning.model,
      planned,
      workspace,
    });
  };
};

/**
 * Runs the cases of a plan in a fresh workspace until they are done or the deadline is reached, and returns the
 * manifest: every case that ran, then the planned cases that did not.
 */
const executeCases = Effect.fnUntraced(function* (plan: CasesPlan, request: RunRequest, deadline: DateTime.Utc) {
  const workspace = yield* specWorkspace(request.planning.checkout);

  const ran = yield* runCases(plan.cases, {
    authorFor: authorOf(request, workspace),
    deadline,
    options: request.browser,
    results: request.results,
    workspace,
  });

  const manifest: Manifest = {
    cases: ran.cases,
    kind: 'cases',
    notTested: [...plan.notTested, ...ran.notTested],
  };

  return manifest;
});

/**
 * Executes a plan: its cases, or nothing when the pull request has nothing to test.
 */
const executePlan = (plan: Plan, request: RunRequest, deadline: DateTime.Utc) => {
  return Match.value(plan).pipe(
    Match.discriminatorsExhaustive('kind')({
      cases: (cases) => {
        return executeCases(cases, request, deadline);
      },
      'nothing-to-test': (nothing) => {
        return Effect.succeed<Manifest>(nothing);
      },
    }),
  );
};

/**
 * One line per case with its verdict, then one per planned case that did not run.
 */
const casesSummary = ({ cases, notTested }: CasesManifest) => {
  const ran = Array.map(cases, (result) => {
    return `${result.verdict}: ${result.id}`;
  });

  const left = Array.map(notTested, (planned) => {
    return `not tested: ${planned.userStory}`;
  });

  return Array.join([...ran, ...left], '\n');
};

/**
 * What the command prints when it is done.
 */
const summary = (manifest: Manifest) => {
  return Match.value(manifest).pipe(
    Match.discriminatorsExhaustive('kind')({
      cases: casesSummary,
      'nothing-to-test': ({ reason }) => {
        return `Nothing to test: ${reason}`;
      },
    }),
  );
};

/**
 * Plans the cases of a pull request, runs each to its verdict and writes the manifest with what the browser kept into
 * the results folder.
 */
const run = Effect.fn('run')(function* (request: RunRequest) {
  const deadline = yield* Effect.map(DateTime.now, DateTime.addDuration(Duration.minutes(request.timeLimitMinutes)));

  yield* prepareResultsFolder(request.results);
  const plan = yield* planWithin(request, deadline);
  const manifest = yield* executePlan(plan, request, deadline);

  yield* writeManifest(request.results, manifest);
  yield* Console.log(`${summary(manifest)}\nResults written to ${request.results}`);
}, Effect.scoped);

/**
 * `run <url> --pr <n>`: Claude plans the cases of a pull request and writes a spec for each, which runs in Chromium
 * against the URL, with `--start` serving it from the working directory for each spec. A failed spec is judged: the
 * site is at fault (`failed`), or the spec is and is repaired, at most twice (`inconclusive` after that). A case that
 * fails is a result, not a failure of the command: it fails only when the run could not be carried out. It needs
 * `ANTHROPIC_API_KEY` and a `gh` login or `GH_TOKEN`, and the working directory must be the pull request's checkout.
 */
export const runCommand = Command.make(
  'run',
  {
    ...planningFlags,
    headers: Flag.KeyValuePair('header').pipe(Flag.optional, Flag.withDescription('An HTTP header every request sends, as name=value; repeatable')),
    ignoredProblems: Flag.String('ignore').pipe(Flag.atLeast(0), Flag.withDescription('Leave out the page problems that contain this text; repeatable')),
    readyUrl: Flag.String('ready-url').pipe(Flag.optional, Flag.withDescription('The URL that answers once the started server is ready (default: the URL)')),
    results: resultsFlag('The folder the manifest, the traces and the screenshots are written to'),
    start: Flag.String('start').pipe(Flag.optional, Flag.withDescription('A command that serves the URL, run in the working directory for each spec')),
    timeLimitMinutes: Flag.Int('time-limit').pipe(
      Flag.withSchema(PositiveIntSchema),
      Flag.withDefault(Duration.toMinutes(DEFAULT_TIME_LIMIT)),
      Flag.withDescription('Minutes the whole run may take, planning included; cases that do not finish in time are listed as not tested'),
    ),
  },
  Effect.fn('runCommand')(
    function* ({ context, headers, ignoredProblems, maxCases, model, pr, readyUrl, results, start, timeLimitMinutes, url }) {
      const path = yield* Path.Path;
      const workingDirectory = path.resolve('.');

      const planning = yield* planningOptions({
        context,
        maxCases,
        model,
        url,
      });

      yield* run({
        browser: browserOptions(
          {
            headers,
            ignoredProblems,
            readyUrl,
            start,
            url,
          },
          workingDirectory,
        ),
        planning,
        pr,
        results: path.resolve(results),
        timeLimitMinutes,
      });
    },
    Effect.catchTag(['BadArgument', 'IllegalArgumentError', 'PlatformError', 'SchemaError'], commandFailed('run')),
    answering,
  ),
).pipe(Command.withDescription('Plan the test cases of a pull request with Claude, run them in Chromium and write the results folder'));
