import { Context, Effect, Function } from 'effect';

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
