import { runProcess } from '@studio/effect-kit';
import { Duration, Effect, Path, Stream } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * How long a bin that ignores its interruption may run on before it is killed.
 */
const SHUTDOWN_GRACE = Duration.seconds(1);

/**
 * A Node option that loads, before the bin, a module that makes reading `process.stdin` throw.
 */
const BROKEN_STDIN = `--import=data:text/javascript,Object.defineProperty(process,'stdin',{get(){throw new Error('stdin unavailable')}})`;

/**
 * The bundled bin `npm run build` writes, from this file's folder.
 */
const BUNDLED_BIN = ['..', '..', 'dist', 'cli.mjs'];

/**
 * Runs the bundled bin with Node and the given Node options, on the given arguments with the given text on its standard
 * input; returns its exit code and what it wrote. Build the package first (`npm run build`; turbo builds it before the
 * tests).
 */
const runNode = Effect.fn('runNode')(function* (nodeOptions: readonly string[], args: readonly string[], input: Effect.Effect<string>) {
  const path = yield* Path.Path;
  const text = yield* input;

  return yield* runProcess(
    ChildProcess.make('node', [...nodeOptions, path.join(import.meta.dirname, ...BUNDLED_BIN), ...args], {
      forceKillAfter: SHUTDOWN_GRACE,
      stdin: Stream.encodeText(Stream.make(text)),
    }),
  );
});

/**
 * Runs the bundled bin with Node, as a hook configuration does, on the given arguments with the given text on its standard
 * input.
 */
export const runBundledBin = (args: readonly string[], input: Effect.Effect<string>) => {
  return runNode([], args, input);
};

/**
 * Runs the bundled bin as {@link runBundledBin} does, in a Node whose `process.stdin` throws, so that the program dies
 * with a defect when it reads its input.
 */
export const runBundledBinWithBrokenStdin = (args: readonly string[], input: Effect.Effect<string>) => {
  return runNode([BROKEN_STDIN], args, input);
};
