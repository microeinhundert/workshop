import { runProcess } from '@studio/effect-kit';
import { Duration, Effect, Path, Stream } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * How long a bin that ignores its interruption may run on before it is killed.
 */
const SHUTDOWN_GRACE = Duration.seconds(1);

/**
 * The bundled bin `npm run build` writes, from this file's folder.
 */
const BUNDLED_BIN = ['..', '..', 'dist', 'cli.mjs'];

/**
 * Runs the bundled bin with Node, as a hook configuration does, on the given arguments with the given text on its standard
 * input; returns its exit code and what it wrote. Build the package first (`npm run build`; turbo builds it before the
 * tests).
 */
export const runBundledBin = Effect.fn('runBundledBin')(function* (args: readonly string[], input: Effect.Effect<string>) {
  const path = yield* Path.Path;
  const text = yield* input;

  return yield* runProcess(
    ChildProcess.make('node', [path.join(import.meta.dirname, ...BUNDLED_BIN), ...args], {
      forceKillAfter: SHUTDOWN_GRACE,
      stdin: Stream.encodeText(Stream.make(text)),
    }),
  );
});
