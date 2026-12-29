import { Array, Console, Effect, Inspectable, Predicate } from 'effect';
import { TestConsole } from 'effect/testing';

/**
 * What an effect printed to the test console while it ran, oldest first, beside the value it gave: the lines as the
 * console keeps them and each stream as text. The console keeps one line per argument of a call and not which call an
 * argument came from, so `Console.log('a', 'b')` gives the lines `a` and `b`, where a real console prints `a b`.
 */
interface Printed<Value> {
  readonly errorLines: readonly unknown[];
  readonly errorText: string;
  readonly logLines: readonly unknown[];
  readonly logText: string;
  readonly value: Value;
}

/**
 * The lines of a test console (`TestConsole.logLines`, `errorLines`) as text: a line that is text stays as it is, any
 * other as its JSON, joined by line breaks. `printedBy` gives it of the lines one effect printed.
 */
export const printedText = (lines: readonly unknown[]) => {
  return Array.join(
    Array.map(lines, (line) => {
      return Inspectable.toStringUnknown(line);
    }),
    '\n',
  );
};

/**
 * A defect where the console of the run is no test console: `TestConsole.logLines` reads a field only a test console
 * has, and on any other the run dies with "Not a valid effect: undefined", which names neither.
 */
const requireTestConsole = Console.consoleWith((console) => {
  if (Predicate.hasProperty(console, 'logLines')) {
    return Effect.void;
  }

  return Effect.die(
    'printedBy: the console is no TestConsole, so it keeps no lines to read. Run the effect in `it.effect` or a `layer(…)` block, which provide one, or provide `TestConsole.layer` (`effect/testing`); `it.live` has none, and neither has a block with `excludeTestServices: true`.',
  );
});

/**
 * Runs an effect and gives the lines it printed to the test console, without those printed before it, as the console
 * keeps them and as text. A test console keeps every line since it was built, and a `layer(…)` block builds it once for
 * all its cases unless it passes `buildPerTest: true`; this reads one run's lines where a case runs several, or where
 * the block shares its console. The cases of the block must not run concurrently, or one case's lines land in
 * another's. Where the run has no test console it dies, and the defect says so.
 */
export const printedBy = Effect.fnUntraced(function* <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) {
  yield* requireTestConsole;

  const logsBefore = yield* TestConsole.logLines;
  const errorsBefore = yield* TestConsole.errorLines;

  const value = yield* effect;

  const logsAfter = yield* TestConsole.logLines;
  const errorsAfter = yield* TestConsole.errorLines;

  const logLines = Array.drop(logsAfter, logsBefore.length);
  const errorLines = Array.drop(errorsAfter, errorsBefore.length);

  const printed: Printed<Value> = {
    errorLines,
    errorText: printedText(errorLines),
    logLines,
    logText: printedText(logLines),
    value,
  };

  return printed;
});
