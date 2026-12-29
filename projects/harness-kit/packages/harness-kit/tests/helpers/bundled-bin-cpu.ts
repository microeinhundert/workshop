import { BigInt, Duration, Effect, FileSystem, Option, Path } from 'effect';

import { type BinRun, programsFirst, runNode } from '#tests/helpers/bundled-bin.ts';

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
 * Runs the given bin, the bundled one if none, in the given project and environment as `runBundledBinIn` does and
 * returns, beside its run, the CPU time the process used, user and system together, as it reported it when it exited.
 */
const runCpuIn = Effect.fn('runCpuIn')(function* ({ bin, env }: Pick<BinRun, 'bin' | 'env'>, project: string, command: { readonly args: readonly string[]; readonly input: Effect.Effect<string> }) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const cpuFile = path.join(project, '.cpu-usage');

  const run = yield* runNode(
    {
      bin,
      env: {
        ...env,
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
 * Runs the bundled bin as `runBundledBinIn` does and returns, beside its run, the CPU
 * time the process used, user and system together, as it reported it when it exited:
 * unlike the time the run took, it hardly grows when other work loads the machine.
 */
export const runBundledBinCpuIn = (project: string, args: readonly string[], input: Effect.Effect<string>) => {
  return runCpuIn(
    {
      bin: Option.none(),
      env: {},
    },
    project,
    {
      args,
      input,
    },
  );
};

/**
 * Runs the bundled bin and measures its CPU time as {@link runBundledBinCpuIn}
 * does, with the programs of the given folder first (`programsFirst`).
 */
export const runBundledBinCpuWithPrograms = (folder: string) => {
  return Effect.fnUntraced(function* (project: string, args: readonly string[], input: Effect.Effect<string>) {
    return yield* runCpuIn(
      {
        bin: Option.none(),
        env: yield* programsFirst(folder),
      },
      project,
      {
        args,
        input,
      },
    );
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

  return yield* runCpuIn(
    {
      bin: Option.some(script),
      env: {},
    },
    project,
    {
      args: [],
      input: Effect.succeed(''),
    },
  );
});
