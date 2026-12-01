import { Array, Effect } from 'effect';
import { TestConsole } from 'effect/testing';

/**
 * What an effect printed to the test console while it ran, oldest first, beside the value it gave.
 */
export interface Printed<Value> {
  readonly errorLines: readonly unknown[];
  readonly logLines: readonly unknown[];
  readonly value: Value;
}

/**
 * Runs an effect and gives the lines it printed to the test console, without those printed before it. A test console
 * keeps every line since it was built, and a `layer(…)` block builds it once for all its cases unless it passes
 * `buildPerTest: true`; this reads one run's lines where a case runs several, or where the block shares its console.
 * The cases of the block must not run concurrently, or one case's lines land in another's.
 */
export const printedBy = Effect.fnUntraced(function* <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) {
  const logsBefore = yield* TestConsole.logLines;
  const errorsBefore = yield* TestConsole.errorLines;

  const value = yield* effect;

  const logLines = yield* TestConsole.logLines;
  const errorLines = yield* TestConsole.errorLines;

  const printed: Printed<Value> = {
    errorLines: Array.drop(errorLines, errorsBefore.length),
    logLines: Array.drop(logLines, logsBefore.length),
    value,
  };

  return printed;
});
