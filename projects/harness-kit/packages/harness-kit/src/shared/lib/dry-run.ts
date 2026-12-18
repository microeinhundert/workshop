import { Array, Context, Effect, Function, Option, Ref } from 'effect';

/**
 * Whether what runs must change nothing outside itself: false in a hook, true for the Policies `harness-kit explain`
 * runs, which provides it. A rule that starts a process or writes a file other than session state (whose dry run is
 * `withoutStateWrites`) does that work through {@link unlessDryRun}.
 */
export const DryRun = Context.Reference<boolean>('@microeinhundert/harness-kit/shared/lib/dry-run/DryRun', {
  defaultValue: Function.constFalse,
});

/**
 * Runs the work, or under a dry run ({@link DryRun}) answers `skipped` in its place without running it: the value the
 * work gives when it goes well, so what follows reads as it would in a hook.
 */
export const unlessDryRun = Effect.fnUntraced(function* <Value, Failure, Requirements>(work: Effect.Effect<Value, Failure, Requirements>, skipped: Value) {
  const dryRun = yield* DryRun;

  if (dryRun) {
    return skipped;
  }

  return yield* work;
});

/**
 * Where the dry run `settings check` runs collects what is out of date, the lines it fails on; any other line a Policy
 * reports there is a warning, which leaves the check passing.
 */
export class DryRunDrift extends Context.Service<DryRunDrift, Ref.Ref<readonly string[]>>()('@microeinhundert/harness-kit/shared/lib/dry-run/DryRunDrift') {}

/**
 * Reports lines that say what is out of date: adds them to {@link DryRunDrift} and answers none where it is provided,
 * answers them otherwise (as for `harness-kit explain`, which prints them as the context they are).
 */
export const reportedDrift = Effect.fnUntraced(function* (lines: readonly string[]) {
  const collected = yield* Effect.serviceOption(DryRunDrift);

  if (Option.isNone(collected)) {
    return lines;
  }

  yield* Ref.update(collected.value, Array.appendAll(lines));

  return Array.empty<string>();
});
