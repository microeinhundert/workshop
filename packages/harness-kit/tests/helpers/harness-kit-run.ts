import { Effect, Function, Stdio } from 'effect';
import { Command } from 'effect/cli';

import { harnessKitCommand } from '#src/app/cli/harness-kit-command.ts';
import { PolicySource } from '#src/features/config/lib/policy-source.ts';
import { HookPolicies } from '#src/features/hook/model/hook-policies.ts';
import type { Policy } from '#src/features/hook/model/policy.ts';
import { type ConfiguredTracker, TrackerSource } from '#src/features/tracker/lib/tracker-source.ts';
import { hookStdio } from '#src/shared/lib/hook-stdio.ts';

/**
 * The command line, run on the given arguments.
 */
const harnessKit = Command.runWith(harnessKitCommand, {
  version: '0.0.0',
});

/**
 * Where a test's command line gets its Policies.
 */
type TestPolicySource = Parameters<typeof PolicySource.of>[0];

/**
 * Runs the command line on the given arguments with the given text on its standard input, getting its Policies from
 * the given source, and the tracker the command line has until a configuration can name one. The suite provides the
 * session state (`SESSION_STATE_LAYER`), which `explain` and the debug log use.
 */
export const runHarnessKitFrom = Effect.fn('runHarnessKitFrom')(function* (source: TestPolicySource, args: readonly string[], input: Effect.Effect<string>) {
  const text = yield* input;

  return yield* harnessKit(args).pipe(Effect.provideService(Stdio.Stdio, hookStdio(text)), Effect.provideService(PolicySource, PolicySource.of(source)), Effect.provideServiceEffect(TrackerSource, TrackerSource.make));
});

/**
 * Runs the command line on the given arguments with the given text on its standard input and the given Policies,
 * whatever configuration it is given.
 */
export const runHarnessKitWith = (policies: readonly Policy[], args: readonly string[], input: Effect.Effect<string>) => {
  return runHarnessKitFrom(
    {
      policiesFor: Function.constant(
        Effect.succeed(
          HookPolicies.of({
            policies,
          }),
        ),
      ),
    },
    args,
    input,
  );
};

/**
 * Runs the command line on the given arguments with the given text on its standard input and no Policies.
 */
export const runHarnessKit = (args: readonly string[], input: Effect.Effect<string>) => {
  return runHarnessKitWith([], args, input);
};

/**
 * Where a test's command line gets its tracker.
 */
type TestTrackerSource = Parameters<typeof TrackerSource.of>[0];

/**
 * Runs the command line on the given arguments with nothing on its standard input and no Policies, getting its tracker
 * from the given source.
 */
export const runHarnessKitOnTrackerFrom = (source: TestTrackerSource, args: readonly string[]) => {
  return harnessKit(args).pipe(
    Effect.provideService(Stdio.Stdio, hookStdio('')),
    Effect.provideService(
      PolicySource,
      PolicySource.of({
        policiesFor: Function.constant(
          Effect.succeed(
            HookPolicies.of({
              policies: [],
            }),
          ),
        ),
      }),
    ),
    Effect.provideService(TrackerSource, TrackerSource.of(source)),
  );
};

/**
 * Runs the command line on the given arguments with nothing on its standard input and no Policies, on the given tracker
 * and settings, whatever configuration it is given.
 */
export const runHarnessKitOnTracker = (configured: ConfiguredTracker, args: readonly string[]) => {
  return runHarnessKitOnTrackerFrom(
    {
      trackerFor: Function.constant(Effect.succeed(configured)),
    },
    args,
  );
};
