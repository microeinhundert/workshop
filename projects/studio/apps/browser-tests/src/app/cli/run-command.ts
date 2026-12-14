import { ToolFailed } from '@microeinhundert/effect-kit';
import { Array, Console, DateTime, Duration, Effect, Function, Match, Option, Path } from 'effect';
import { Command, Flag } from 'effect/cli';

import { maxCasesFlag, modelFlag, PositiveIntSchema, pullRequestFlag } from '#src/app/cli/planning-flags.ts';
import { portFlag } from '#src/app/cli/port-flag.ts';
import { resultsFlag } from '#src/app/cli/results-flag.ts';
import { type SpecWorkspace, specWorkspace } from '#src/features/authoring/api/spec-workspace.ts';
import { claudeAuthor } from '#src/features/authoring/lib/claude-author.ts';
import { fixedAuthor } from '#src/features/authoring/lib/fixed-author.ts';
import { FIXED_CASE, FIXED_SPEC } from '#src/features/authoring/model/fixed-case.ts';
import { BrowsersFolder } from '#src/features/browser/api/browsers-folder.ts';
import { planPullRequest } from '#src/features/plan/lib/planner.ts';
import type { CasesPlan, Plan, PlannedCase } from '#src/features/plan/model/plan.ts';
import { checkPullRequestCheckout } from '#src/features/pull-request/api/pull-request-checkout.ts';
import { PullRequests } from '#src/features/pull-request/api/pull-requests.ts';
import { prepareResultsFolder, writeManifest } from '#src/features/results/api/results-folder.ts';
import type { CasesManifest, Manifest } from '#src/features/results/model/manifest.ts';
import { runCases, timeLeft } from '#src/features/run/lib/plan-run.ts';
import { standInServerLayer } from '#src/features/stand-in/lib/stand-in-server.ts';
import { commandFailed } from '#src/shared/model/tool-failures.ts';

/**
 * How long a run may take unless the caller picks another limit.
 */
const DEFAULT_TIME_LIMIT = Duration.minutes(20);

/**
 * The plan of a run without a pull request: the hand-written fixed case.
 */
const FIXED_PLAN: Plan = {
  cases: [FIXED_CASE],
  kind: 'cases',
  notTested: [],
};

/**
 * What `run` is started with.
 */
interface RunCommandOptions {
  readonly maxCases: number;
  readonly model: string;
  readonly port: Option.Option<number>;
  readonly pr: Option.Option<number>;
  readonly results: string;
  readonly timeLimitMinutes: number;
}

/**
 * The plan of the run: Claude's plan for the pull request, or the fixed case when no pull request is given.
 */
const planOf = ({ maxCases, model, pr }: RunCommandOptions) => {
  return Option.match(pr, {
    onNone: Function.constant(Effect.succeed(FIXED_PLAN)),
    onSome: Effect.fnUntraced(function* (number) {
      const pullRequests = yield* PullRequests;
      const pullRequest = yield* Effect.flatMap(pullRequests.read(number), checkPullRequestCheckout);

      return yield* planPullRequest(pullRequest, {
        maxCases,
        model,
      });
    }),
  });
};

/**
 * Who authors the spec of a case: Claude for a pull request's plan, the hand-written spec for the fixed case.
 */
const authorOf = ({ model, pr }: RunCommandOptions, workspace: SpecWorkspace) => {
  return (planned: PlannedCase) => {
    if (Option.isNone(pr)) {
      return Effect.succeed(fixedAuthor(FIXED_SPEC));
    }

    return claudeAuthor({
      model,
      planned,
      workspace,
    });
  };
};

/**
 * What the run prints about a manifest that tested something: one line per case, then one per planned case that did
 * not run.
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
 * What the run prints about its manifest: one line per case, or the reason nothing was tested.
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
 * Where and until when a run executes its plan: the results folder and the deadline the time limit set when the
 * command started.
 */
interface RunTarget {
  readonly deadline: DateTime.Utc;
  readonly results: string;
}

/**
 * Plans within the run's time limit, which planning shares with the cases: a planning the deadline interrupts fails
 * the run, since no case could run after it.
 */
const planWithin = Effect.fnUntraced(function* (options: RunCommandOptions, deadline: DateTime.Utc) {
  const left = yield* timeLeft(deadline);

  return yield* Effect.timeoutOrElse(planOf(options), {
    duration: left,
    orElse: () => {
      return Effect.fail(
        ToolFailed.make({
          message: `Planning did not finish within the time limit of ${options.timeLimitMinutes} minutes.`,
          output: '',
        }),
      );
    },
  });
});

/**
 * Executes the cases of a plan into its manifest before the deadline.
 */
const executeCases = Effect.fnUntraced(function* (plan: CasesPlan, options: RunCommandOptions, { deadline, results }: RunTarget) {
  const workspace = yield* specWorkspace;

  const ran = yield* runCases(plan.cases, {
    authorFor: authorOf(options, workspace),
    deadline,
    port: options.port,
    results,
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
 * Executes a plan into its manifest before the deadline. A plan with nothing to test starts no Site and no browser.
 */
const executePlan = (plan: Plan, options: RunCommandOptions, target: RunTarget) => {
  return Match.value(plan).pipe(
    Match.discriminatorsExhaustive('kind')({
      cases: (cases) => {
        return executeCases(cases, options, target);
      },
      'nothing-to-test': (nothing) => {
        return Effect.succeed<Manifest>(nothing);
      },
    }),
  );
};

/**
 * Plans, runs and writes the results folder: the manifest and one recording per case. A case that fails or stays
 * inconclusive is a result, not an error; the command fails only when the run could not be carried out.
 */
const run = Effect.fn('run')(
  function* (options: RunCommandOptions) {
    const path = yield* Path.Path;
    const folder = path.resolve(options.results);

    const deadline = yield* Effect.map(DateTime.now, DateTime.addDuration(Duration.minutes(options.timeLimitMinutes)));

    yield* prepareResultsFolder(folder);
    const plan = yield* planWithin(options, deadline);

    const manifest = yield* executePlan(plan, options, {
      deadline,
      results: folder,
    });

    yield* writeManifest(folder, manifest);

    yield* Console.log(`${summary(manifest)}\nResults written to ${folder}`);
  },
  Effect.scoped,
  Effect.catchTag(['BadArgument', 'IllegalArgumentError', 'PlatformError', 'SchemaError'], commandFailed('run')),
);

/**
 * `run`: executes the test cases against the Site with a fake BFL, each seeded and recorded, and writes the results
 * folder the `report` command reads. With `--pr`, Claude plans the cases and writes their specs; without, the
 * hand-written fixed case runs.
 */
export const runCommand = Command.make(
  'run',
  {
    maxCases: maxCasesFlag,
    model: modelFlag,
    port: portFlag,
    pr: Flag.optional(pullRequestFlag),
    results: resultsFlag('Folder the manifest and the recordings are written to'),
    timeLimitMinutes: Flag.Int('time-limit').pipe(
      Flag.withDescription('Minutes the whole run may take, planning included; cases that do not finish in time are listed as not tested'),
      Flag.withSchema(PositiveIntSchema),
      Flag.withDefault(Duration.toMinutes(DEFAULT_TIME_LIMIT)),
    ),
  },
  run,
).pipe(Command.withDescription('Run the test cases in a recorded browser and write the results folder'), Command.provide(BrowsersFolder.layerNoDeps), Command.provide(standInServerLayer));
