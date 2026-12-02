import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { runProcess } from '@microeinhundert/effect-kit';
import { Array, Console, Effect, FileSystem, Option, Path, Stdio, Stream } from 'effect';
import { ChildProcess } from 'effect/process';

import { type HookEvent, type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { HOOK_NODE_OPTIONS } from '#src/features/settings/model/hook-settings.ts';
import { hookInputOf, hookPayloadOf, postToolUseEdit, preToolUse } from '#src/features/testing/lib/hook-payloads.ts';

import { type Build, prepareBuilds, SHUTDOWN_GRACE } from './hook-builds.ts';
import { comparisonLine, instructionsOf, type PayloadCounts } from './instruction-counts.ts';
import { MeasurementFailed } from './measurement-failures.ts';
import { labelOf, requestOf } from './measurement-request.ts';

/**
 * A hook payload the measurement runs the bin on: its name in the report, its event and the call.
 */
interface MeasuredPayload {
  readonly event: HookEvent;
  readonly input: HookInput;
  readonly name: string;
}

/**
 * The payloads measured: a prompt, a Bash call of the main agent, which loads the shell parser, one of the verifier,
 * which the repository's command tables screen too (the call `tests/app/cli.startup.test.ts` times), and an edit.
 */
const PAYLOADS: readonly MeasuredPayload[] = [
  {
    event: 'UserPromptSubmit',
    input: hookInputOf('UserPromptSubmit'),
    name: 'UserPromptSubmit',
  },
  {
    event: 'PreToolUse',
    input: preToolUse('git status'),
    name: 'PreToolUse Bash',
  },
  {
    event: 'PreToolUse',
    input: HookInputSchema.cases.PreToolUse.make({
      ...preToolUse('npm run test -- --filter=@microeinhundert/studio-site'),
      agentType: Option.some('verifier'),
    }),
    name: 'PreToolUse Bash verifier',
  },
  {
    event: 'PostToolUse',
    input: postToolUseEdit('README.md'),
    name: 'PostToolUse Edit',
  },
];

/**
 * How many unmeasured runs warm each build per payload first, filling Node's compile cache.
 */
const WARM_RUNS = 2;

/**
 * One build of the bin on one payload.
 */
interface HookRun {
  readonly build: Build;
  readonly payload: MeasuredPayload;
}

/**
 * The arguments of Node for one hook run of a build's bin, as a hook configuration writes them.
 */
const hookArguments = (path: Path.Path, hookRun: HookRun): readonly string[] => {
  return [...HOOK_NODE_OPTIONS, path.join(hookRun.build.packageRoot, 'dist', 'cli.mjs'), 'hook', hookRun.payload.event];
};

/**
 * Runs a command in the build's project with the payload on its standard input, as Claude Code runs a hook.
 */
const runHook = Effect.fn('runHook')(function* (hookRun: HookRun, command: string, args: readonly string[]) {
  const text = yield* hookPayloadOf(hookRun.payload.input);

  return yield* runProcess(
    ChildProcess.make(command, args, {
      cwd: hookRun.build.project,
      env: {
        CLAUDE_PROJECT_DIR: hookRun.build.project,
        NODE_V8_COVERAGE: undefined,
      },
      extendEnv: true,
      forceKillAfter: SHUTDOWN_GRACE,
      stdin: Stream.encodeText(Stream.make(text)),
    }),
  ).pipe(
    Effect.mapError((error) => {
      return MeasurementFailed.make({
        cause: error,
        message: `The ${hookRun.build.name} bin could not run on ${hookRun.payload.name}: ${error.message}`,
      });
    }),
  );
});

/**
 * A measured run: the build it ran and the instructions it executed.
 */
interface RunCount {
  readonly build: Build['name'];
  readonly count: number;
}

/**
 * The instructions one warm run of a build's bin executes on the payload, as `valgrind --tool=callgrind` counts them,
 * its output written to the given file.
 */
const countOfRun = Effect.fn('countOfRun')(function* (hookRun: HookRun, outputFile: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* runHook(hookRun, 'valgrind', ['--tool=callgrind', `--callgrind-out-file=${outputFile}`, '--trace-children=no', 'node', ...hookArguments(path, hookRun)]);

  const output = yield* fileSystem.readFileString(outputFile);

  const count = yield* Effect.fromOption(instructionsOf(output)).pipe(
    Effect.mapError(() => {
      return MeasurementFailed.make({
        message: `callgrind wrote no instruction total for the ${hookRun.build.name} bin on ${hookRun.payload.name} (${outputFile}).`,
      });
    }),
  );

  const measured: RunCount = {
    build: hookRun.build.name,
    count,
  };

  return measured;
});

/**
 * The counts of the runs of one build, in the order they ran.
 */
const countsOfBuild = (counts: readonly RunCount[], name: Build['name']): readonly number[] => {
  return Array.flatMap(counts, (entry) => {
    if (entry.build !== name) {
      return [];
    }

    return [entry.count];
  });
};

/**
 * What a measurement compares and how: the build before the change and the one after it, the runs of each per payload,
 * and the file callgrind writes its output to.
 */
interface Measurement {
  readonly builds: readonly [Build, Build];
  readonly outputFile: string;
  readonly runs: number;
}

/**
 * The builds in the order a round runs them: the one before the change first in odd rounds, the one after it first in
 * even ones.
 */
const orderOfRound = (builds: readonly [Build, Build], round: number): readonly Build[] => {
  const [before, after] = builds;

  if (round % 2 === 0) {
    return [after, before];
  }

  return [before, after];
};

/**
 * Runs each build on the payload {@link WARM_RUNS} times without measuring, so the measured runs find Node's compile
 * cache filled.
 */
const warmUp = Effect.fn('warmUp')(function* (measurement: Measurement, payload: MeasuredPayload) {
  const path = yield* Path.Path;

  const hookRuns = Array.flatMap(Array.range(1, WARM_RUNS), () => {
    return Array.map(measurement.builds, (build) => {
      const hookRun: HookRun = {
        build,
        payload,
      };

      return hookRun;
    });
  });

  yield* Effect.forEach(
    hookRuns,
    (hookRun) => {
      return runHook(hookRun, 'node', hookArguments(path, hookRun));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * One measured round on a payload: a run of each build, in the round's order.
 */
const measureRound = (measurement: Measurement, payload: MeasuredPayload, round: number) => {
  return Effect.forEach(
    orderOfRound(measurement.builds, round),
    (build) => {
      return countOfRun(
        {
          build,
          payload,
        },
        measurement.outputFile,
      );
    },
    {
      concurrency: 1,
    },
  );
};

/**
 * Warms both builds on a payload, then measures them in rounds, alternating which goes first, and gives the counts.
 */
const countsOf = Effect.fn('countsOf')(function* (measurement: Measurement, payload: MeasuredPayload) {
  yield* warmUp(measurement, payload);

  const rounds = yield* Effect.forEach(
    Array.range(1, measurement.runs),
    (round) => {
      return measureRound(measurement, payload, round);
    },
    {
      concurrency: 1,
    },
  );

  const counts = Array.flatten(rounds);

  const measured: PayloadCounts = {
    after: countsOfBuild(counts, 'after'),
    before: countsOfBuild(counts, 'before'),
    payload: payload.name,
  };

  return measured;
});

/**
 * Prepares the two builds the command line names (`[before] [after] [--runs N]`: a revision, built in a detached worktree,
 * or a built `dist` folder, run as it is; `HEAD` and the working tree unless given), and prints, for a few hook
 * payloads, how many instructions a warm hook run of each bin executes (`valgrind --tool=callgrind`): unlike CPU time,
 * the count hardly varies with the machine's load, so it resolves a change of a few milliseconds that timing cannot.
 */
const measureHookInstructions = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const stdio = yield* Stdio.Stdio;
  const args = yield* stdio.args;
  const request = yield* requestOf(args);

  const scratch = yield* fileSystem.makeTempDirectoryScoped({
    prefix: 'harness-kit-instructions-',
  });

  const measurement: Measurement = {
    builds: yield* prepareBuilds(request, scratch),
    outputFile: path.join(scratch, 'callgrind.out'),
    runs: request.runs,
  };

  yield* Console.log(`Instructions of a warm hook run, median of ${request.runs}: ${labelOf(request.before)} → ${labelOf(request.after)}`);

  yield* Effect.forEach(
    PAYLOADS,
    (payload) => {
      return Effect.flatMap(countsOf(measurement, payload), (counts) => {
        return Console.log(comparisonLine(counts));
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

measureHookInstructions.pipe(Effect.scoped, Effect.provide(NodeServices.layer), NodeRuntime.runMain());
