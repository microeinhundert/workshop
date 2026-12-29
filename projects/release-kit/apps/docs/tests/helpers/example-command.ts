import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { hermeticGit } from '@microeinhundert/git/testing';
import { inRealTime } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, FileSystem, Path, pipe, Result, String, Struct } from 'effect';
import { ChildProcess } from 'effect/process';

import { referenceGeneration } from '#src/shared/lib/generated-pages.ts';

/**
 * Where the pages say the example repository lies, in place of the temporary folder a test makes it in.
 */
const SHOWN_ROOT = '/work/acme';

/**
 * What differs from run to run or from release to release, with what the pages show in its place: the id of a process,
 * the size of an archive, the speed of an upload, the digest of a file and the version of release-kit.
 */
const MEASURED = [
  {
    found: /(?<=^\(node:)\d+/gmu,
    shown: '4242',
  },
  {
    found: /(?<=^Packed .* into )\d+ B/gmu,
    shown: '328 B',
  },
  {
    found: /(?<=: 100 % \().*(?=\)$)/gmu,
    shown: '328 B of 328 B, 1.2 MiB/s',
  },
  {
    found: /(?<=sha256:)[\da-f]{64}/gu,
    shown: 'ad3a89af945479cf62b26ad171ae61668bc72ac6d3375365ed7fe8ae5b5c119a',
  },
  {
    found: /(?<=the workflow release-kit )\S+(?= ships)/gu,
    shown: '0.4.1',
  },
];

/**
 * How long a command may take before the test says so: some seconds of work, on a machine under load.
 */
const COMMAND_LIMIT = Duration.seconds(30);

/**
 * The environment variables of the machine that change what release-kit does or prints. Turborepo sets the first:
 * Node.js warns where a colour is both forced and refused. The launcher runs the source instead of the build
 * where `MICROEINHUNDERT_SOURCE` is set, and a job of GitHub Actions, as CI runs the tests in, sets the others.
 */
const MACHINE = {
  FORCE_COLOR: undefined,
  GITHUB_ACTIONS: undefined,
  GITHUB_EVENT_NAME: undefined,
  GITHUB_OUTPUT: undefined,
  GITHUB_REF_NAME: undefined,
  GITHUB_RUN_ID: undefined,
  GITHUB_STEP_SUMMARY: undefined,
  MICROEINHUNDERT_SOURCE: undefined,
  NO_COLOR: '1',
  NODE_V8_COVERAGE: undefined,
};

/**
 * What the reader sees of a command: all it printed, its standard output first, and its exit code.
 */
export interface ExampleRun {
  readonly exitCode: number;
  readonly printed: string;
}

/**
 * The environment variables a command runs with beside the test's own.
 */
export type ExampleEnvironment = {
  readonly [Name in string]: string | undefined;
};

/**
 * A command's output as the pages show it: the repository at {@link SHOWN_ROOT} and everything measured the same.
 */
const shown = (root: string, output: string) => {
  return Array.reduce(MEASURED, pipe(output, String.replaceAll(root, SHOWN_ROOT)), (text, measured) => {
    return pipe(text, String.replace(measured.found, measured.shown));
  });
};

/**
 * Runs `release-kit` with the given arguments in the repository, as a reader
 * does after the install, with a git that reads no configuration of the machine.
 */
export const runExample = Effect.fnUntraced(function* (root: string, args: readonly string[], environment: ExampleEnvironment = {}) {
  const path = yield* Path.Path;
  const kit = yield* referenceGeneration.folder;

  const run = yield* runProcess(
    ChildProcess.make('node', [path.join(kit, 'bin', 'release-kit.mjs'), ...args], {
      cwd: root,
      env: Struct.assign(MACHINE, environment),
      extendEnv: true,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  ).pipe(hermeticGit, Effect.scoped, inRealTime(`release-kit ${Array.join(args, ' ')}`, COMMAND_LIMIT));

  const answered: ExampleRun = {
    exitCode: run.exitCode,
    printed: shown(root, String.concat(run.stdout, run.stderr)),
  };

  return answered;
});

/**
 * The text of all that the installed release-kit runs: the modules of its build and the workflow it ships.
 */
export const shippedText = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const kit = yield* referenceGeneration.folder;
  const built = yield* fileSystem.readDirectory(path.join(kit, 'dist'));

  const modules = Array.filterMap(built, (name) => {
    if (!pipe(name, String.endsWith('.mjs'))) {
      return Result.failVoid;
    }

    return Result.succeed(path.join(kit, 'dist', name));
  });

  const texts = yield* Effect.forEach(
    [path.join(kit, 'workflow', 'release-kit.yml'), ...modules],
    (file) => {
      return fileSystem.readFileString(file);
    },
    {
      concurrency: 1,
    },
  );

  return Array.join(texts, '\n');
});
