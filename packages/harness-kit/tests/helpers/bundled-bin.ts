import { runProcess } from '@studio/effect-kit';
import { Duration, Effect, Option, Path, Stream, Struct } from 'effect';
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
 * Where the bundled bin runs: the environment it gets beside the test's own, its Node options, and the project Claude
 * Code runs the hook in, if any.
 */
interface BinRun {
  readonly env: { readonly [Name in string]: string };
  readonly nodeOptions: readonly string[];
  readonly project: Option.Option<string>;
}

/**
 * The environment every run of the bin gets beside the test's own: without what `test:coverage` sets for its own
 * process (`NODE_V8_COVERAGE`, which makes the bin write coverage, and `NODE_DISABLE_COMPILE_CACHE`, which turns off the
 * compile cache the bin relies on), since no hook Claude Code runs has them.
 */
const HOOK_ENVIRONMENT = {
  NODE_DISABLE_COMPILE_CACHE: undefined,
  NODE_V8_COVERAGE: undefined,
};

/**
 * The working directory and environment of a hook run in the given project, if any: Claude Code runs a hook in the
 * project's folder and names it in `CLAUDE_PROJECT_DIR`.
 */
const projectOptions = (run: BinRun) => {
  return Option.match(run.project, {
    onNone: () => {
      return {
        env: Struct.assign(HOOK_ENVIRONMENT, run.env),
        extendEnv: true,
      };
    },
    onSome: (root) => {
      return {
        cwd: root,
        env: {
          ...HOOK_ENVIRONMENT,
          ...run.env,
          CLAUDE_PROJECT_DIR: root,
        },
        extendEnv: true,
      };
    },
  });
};

/**
 * Runs the bundled bin with Node as the given run says, on the given arguments with the given text on its standard
 * input; returns its exit code and what it wrote. Build the package first (`npm run build`; turbo builds it before the
 * tests).
 */
const runNode = Effect.fn('runNode')(function* (run: BinRun, args: readonly string[], input: Effect.Effect<string>) {
  const path = yield* Path.Path;
  const text = yield* input;

  return yield* runProcess(
    ChildProcess.make('node', [...run.nodeOptions, path.join(import.meta.dirname, ...BUNDLED_BIN), ...args], {
      ...projectOptions(run),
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
  return runNode(
    {
      env: {},
      nodeOptions: [],
      project: Option.none(),
    },
    args,
    input,
  );
};

/**
 * Runs the bundled bin as {@link runBundledBin} does, as a hook of the project in the given folder: there, and with
 * `CLAUDE_PROJECT_DIR` naming it.
 */
export const runBundledBinIn = (project: string, args: readonly string[], input: Effect.Effect<string>) => {
  return runNode(
    {
      env: {},
      nodeOptions: [],
      project: Option.some(project),
    },
    args,
    input,
  );
};

/**
 * Runs the bundled bin as {@link runBundledBin} does, in a Node whose `process.stdin` throws, so that the program dies
 * with a defect when it reads its input.
 */
export const runBundledBinWithBrokenStdin = (args: readonly string[], input: Effect.Effect<string>) => {
  return runNode(
    {
      env: {},
      nodeOptions: [BROKEN_STDIN],
      project: Option.none(),
    },
    args,
    input,
  );
};

/**
 * Runs the bundled bin as {@link runBundledBinIn} does, with its debug log on (`HARNESS_KIT_DEBUG=1`).
 */
export const runBundledBinDebugIn = (project: string, args: readonly string[], input: Effect.Effect<string>) => {
  return runNode(
    {
      env: {
        HARNESS_KIT_DEBUG: '1',
      },
      nodeOptions: [],
      project: Option.some(project),
    },
    args,
    input,
  );
};
