import { inject } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { BigInt, Config, Duration, Effect, FileSystem, Function, Number, Option, Path, Stream, String, Struct } from 'effect';
import { ChildProcess } from 'effect/process';

import { HOOK_NODE_OPTIONS } from '#src/features/settings/model/hook-settings.ts';

/**
 * A Node option that loads, before the bin, a module that makes reading `process.stdin` throw.
 */
const BROKEN_STDIN = `--import=data:text/javascript,Object.defineProperty(process,'stdin',{get(){throw new Error('stdin unavailable')}})`;

/**
 * The variable that names the file {@link CPU_REPORT} writes to.
 */
const CPU_FILE_VARIABLE = 'HARNESS_KIT_TEST_CPU_FILE';

/**
 * A Node option that loads, before the bin, a module that writes the CPU time the process has used, user and system
 * together in microseconds (`process.cpuUsage()`), to the file {@link CPU_FILE_VARIABLE} names when the process exits.
 */
const CPU_REPORT = `--import=data:text/javascript,import{writeFileSync}from'node:fs';process.on('exit',()=>{const u=process.cpuUsage();writeFileSync(process.env.${CPU_FILE_VARIABLE},String(u.user+u.system))})`;

/**
 * The variable that names the file {@link RUN_TIME_REPORT} writes to.
 */
const RUN_TIME_FILE_VARIABLE = 'HARNESS_KIT_TEST_RUN_TIME_FILE';

/**
 * A Node option that loads, before the bin, a module that writes how long the bin ran, from just before its code loads
 * to the process's exit, in milliseconds (`performance.now()`), to the file {@link RUN_TIME_FILE_VARIABLE} names.
 */
const RUN_TIME_REPORT = `--import=data:text/javascript,import{writeFileSync}from'node:fs';const t=performance.now();process.on('exit',()=>{writeFileSync(process.env.${RUN_TIME_FILE_VARIABLE},String(performance.now()-t))})`;

/**
 * The bundled bin `npm run build` writes, from this file's folder.
 */
const BUNDLED_BIN = ['..', '..', 'dist', 'cli.mjs'];

/**
 * The folder, below the package that holds the bundle, in which the bin keeps Node's compile cache, unless
 * `NODE_COMPILE_CACHE` names another, as path segments.
 */
export const BUNDLE_COMPILE_CACHE = ['node_modules', '.cache', 'harness-kit', 'compile-cache'];

/**
 * The path of the bundled bin, once the global setup found it built after its sources last changed; otherwise the test
 * stops with what is wrong and the advice to build (`tests/helpers/bundle-freshness.ts`), since a stale bundle fails
 * like a regression of the code.
 */
export const freshBundledBin = Effect.gen(function* () {
  const path = yield* Path.Path;
  const problem = inject('staleBundle');

  if (String.isNonEmpty(problem)) {
    return yield* Effect.die(new Error(problem));
  }

  return path.join(import.meta.dirname, ...BUNDLED_BIN);
});

/**
 * Where the bundled bin runs: the bin, the package's own bundle unless another is given (a {@link copiedBundle}), the
 * environment it gets beside the test's own (a variable given as `undefined` is left out), its Node options, and the
 * project Claude Code runs the hook in, if any.
 */
interface BinRun {
  readonly bin: Option.Option<string>;
  readonly env: { readonly [Name in string]: string | undefined };
  readonly nodeOptions: readonly string[];
  readonly project: Option.Option<string>;
}

/**
 * The environment every run of the bin gets beside the test's own: without what `test:coverage` sets for its own
 * process (`NODE_V8_COVERAGE`, which makes the bin write coverage, and `NODE_DISABLE_COMPILE_CACHE`, which turns off
 * the compile cache the bin relies on), since no hook Claude Code runs has them, and with the compile cache in the test
 * run's own folder (`NODE_COMPILE_CACHE`, `tests/helpers/compile-cache-isolation.ts`) instead of the kit's.
 */
export const binEnvironment = () => {
  return {
    NODE_COMPILE_CACHE: inject('compileCache'),
    NODE_DISABLE_COMPILE_CACHE: undefined,
    NODE_V8_COVERAGE: undefined,
  };
};

/**
 * The working directory and environment of a hook run in the given project, if any: Claude Code runs a hook in the
 * project's folder and names it in `CLAUDE_PROJECT_DIR`.
 */
const projectOptions = (run: BinRun) => {
  return Option.match(run.project, {
    onNone: () => {
      return {
        env: Struct.assign(binEnvironment(), run.env),
        extendEnv: true,
      };
    },
    onSome: (root) => {
      return {
        cwd: root,
        env: {
          ...binEnvironment(),
          ...run.env,
          CLAUDE_PROJECT_DIR: root,
        },
        extendEnv: true,
      };
    },
  });
};

/**
 * Runs the bin with Node as the given run says, with the Node options a hook configuration passes
 * (`HOOK_NODE_OPTIONS`), on the given arguments with the given text on its standard input; returns its exit code and
 * what it wrote. Build the package first (`npm run build`; turbo builds it before the tests).
 */
const runNode = Effect.fn('runNode')(function* (run: BinRun, args: readonly string[], input: Effect.Effect<string>) {
  const bin = yield* Option.match(run.bin, {
    onNone: Function.constant(freshBundledBin),
    onSome: Effect.succeed,
  });

  const text = yield* input;

  return yield* runProcess(
    ChildProcess.make('node', [...HOOK_NODE_OPTIONS, ...run.nodeOptions, bin, ...args], {
      ...projectOptions(run),
      forceKillAfter: PROCESS_GRACE,
      stdin: Stream.encodeText(Stream.make(text)),
    }),
  );
});

/**
 * Copies the bundle, the whole of `dist/`, into `dist/` of the given folder, as another install of
 * the kit holds it, and returns the path of the copy's bin.
 */
export const copiedBundle = Effect.fn('copiedBundle')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const bin = yield* freshBundledBin;
  const dist = path.join(folder, 'dist');

  yield* fileSystem.copy(path.dirname(bin), dist);

  return path.join(dist, 'cli.mjs');
});

/**
 * A run of a {@link copiedBundle}: its bin, the project it answers a hook of, and the environment it gets beside the
 * test's own, a variable given as `undefined` left out.
 */
interface BundleCopyRun {
  readonly bin: string;
  readonly env: BinRun['env'];
  readonly project: string;
}

/**
 * Runs a {@link copiedBundle} as {@link runBundledBinIn} runs the package's own, with the given environment.
 */
export const runBundleCopyIn = (copy: BundleCopyRun, args: readonly string[], input: Effect.Effect<string>) => {
  return runNode(
    {
      bin: Option.some(copy.bin),
      env: copy.env,
      nodeOptions: [],
      project: Option.some(copy.project),
    },
    args,
    input,
  );
};

/**
 * Runs the bundled bin with Node, as a hook configuration does, on the given arguments with the given text on its
 * standard input.
 */
export const runBundledBin = (args: readonly string[], input: Effect.Effect<string>) => {
  return runNode(
    {
      bin: Option.none(),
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
      bin: Option.none(),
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
      bin: Option.none(),
      env: {},
      nodeOptions: [BROKEN_STDIN],
      project: Option.none(),
    },
    args,
    input,
  );
};

/**
 * The platform and Node version a run of the bin simulates, as Node names them (`process.platform`,
 * `process.versions.node`).
 */
export interface SimulatedEnvironment {
  readonly node: string;
  readonly platform: string;
}

/**
 * A Node option that loads, before the bin, a module that makes the process report the given platform and Node version.
 */
const simulatedEnvironment = (environment: SimulatedEnvironment) => {
  return `--import=data:text/javascript,Object.defineProperty(process,'platform',{value:'${environment.platform}'});Object.defineProperty(process,'versions',{value:{...process.versions,node:'${environment.node}'}})`;
};

/**
 * Runs the bundled bin as {@link runBundledBinIn} does, in a Node that reports the given platform and Node version,
 * such as one the kit does not run on.
 */
export const runBundledBinOn = (environment: SimulatedEnvironment) => {
  return (project: string, args: readonly string[], input: Effect.Effect<string>) => {
    return runNode(
      {
        bin: Option.none(),
        env: {},
        nodeOptions: [simulatedEnvironment(environment)],
        project: Option.some(project),
      },
      args,
      input,
    );
  };
};

/**
 * Runs the bundled bin as {@link runBundledBinIn} does, with the programs of the given folder in front of every other
 * on `PATH`, so a stand-in there answers in place of the program it is named after.
 */
export const runBundledBinWithPrograms = (folder: string) => {
  return Effect.fnUntraced(function* (project: string, args: readonly string[], input: Effect.Effect<string>) {
    const programs = yield* Config.String('PATH');

    return yield* runNode(
      {
        bin: Option.none(),
        env: {
          PATH: `${folder}:${programs}`,
        },
        nodeOptions: [],
        project: Option.some(project),
      },
      args,
      input,
    );
  });
};

/**
 * Runs the bundled bin as {@link runBundledBinIn} does, with its debug log on (`HARNESS_KIT_DEBUG=1`).
 */
export const runBundledBinDebugIn = (project: string, args: readonly string[], input: Effect.Effect<string>) => {
  return runNode(
    {
      bin: Option.none(),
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

/**
 * Runs the given bin, the bundled one if none, in the given project as {@link runBundledBinIn} does and returns, beside
 * its run, the CPU time the process used, user and system together, as it reported it when it exited.
 */
const runCpuIn = Effect.fn('runCpuIn')(function* (bin: Option.Option<string>, project: string, command: { readonly args: readonly string[]; readonly input: Effect.Effect<string> }) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const cpuFile = path.join(project, '.cpu-usage');

  const run = yield* runNode(
    {
      bin,
      env: {
        [CPU_FILE_VARIABLE]: cpuFile,
      },
      nodeOptions: [CPU_REPORT],
      project: Option.some(project),
    },
    command.args,
    command.input,
  );

  const text = yield* fileSystem.readFileString(cpuFile);
  const micros = yield* Effect.fromOption(BigInt.fromString(text));

  return {
    cpu: Duration.micros(micros),
    run,
  };
});

/**
 * Runs the bundled bin as {@link runBundledBinIn} does and returns, beside its run, the CPU time the process used, user
 * and system together, as it reported it when it exited: unlike the time the run took, it hardly grows when other work
 * loads the machine.
 */
export const runBundledBinCpuIn = (project: string, args: readonly string[], input: Effect.Effect<string>) => {
  return runCpuIn(Option.none(), project, {
    args,
    input,
  });
};

/**
 * The script {@link runReferenceCpuIn} runs, a plain Node module in the place for spawned scripts
 * (`tests/fixtures/spawned/`), from this file's folder.
 */
const REFERENCE_SCRIPT = ['..', 'fixtures', 'spawned', 'reference-work.mjs'];

/**
 * Runs a fixed piece of work that uses no code of the kit ({@link REFERENCE_SCRIPT}) in the given project, started as
 * the bin is, and returns, beside its run, the CPU time it used. Measured next to the bin, it shows how much the
 * machine inflates CPU time at that moment, which a change of the kit cannot move.
 */
export const runReferenceCpuIn = Effect.fn('runReferenceCpuIn')(function* (project: string) {
  const path = yield* Path.Path;
  const script = path.join(import.meta.dirname, ...REFERENCE_SCRIPT);

  return yield* runCpuIn(Option.some(script), project, {
    args: [],
    input: Effect.succeed(''),
  });
});

/**
 * Runs the bundled bin as {@link runBundledBinIn} does and returns, beside its run, how long the bin ran as it reported
 * it when it exited: unlike the time the run took from here, it leaves out starting the process and Node, which a
 * loaded machine slows most.
 */
export const runBundledBinTimedIn = Effect.fn('runBundledBinTimedIn')(function* (project: string, args: readonly string[], input: Effect.Effect<string>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const timeFile = path.join(project, '.run-time');

  const run = yield* runNode(
    {
      bin: Option.none(),
      env: {
        [RUN_TIME_FILE_VARIABLE]: timeFile,
      },
      nodeOptions: [RUN_TIME_REPORT],
      project: Option.some(project),
    },
    args,
    input,
  );

  const text = yield* fileSystem.readFileString(timeFile);
  const millis = yield* Effect.fromOption(Number.parse(text));

  return {
    ran: Duration.millis(millis),
    run,
  };
});
