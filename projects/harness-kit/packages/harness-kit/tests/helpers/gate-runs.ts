import { NodeServices } from '@effect/platform-node';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Cause, ConfigProvider, Duration, Effect, FileSystem, Inspectable, Layer, Option, Path, pipe, Schedule, Schema, String } from 'effect';
import { Digest } from 'effect/crypto';
import { ChildProcess } from 'effect/process';
import { TestConsole } from 'effect/testing';

import type { GateRequest } from '#src/features/gate/model/gate-request.ts';
import { pidOf } from '#src/features/gate/model/gate-run-id.ts';
import { GateNameSchema } from '#src/features/gate/model/gate.ts';
import { CommandExited } from '#src/shared/model/command-failures.ts';

/**
 * The services a gate run needs; a suite that runs on the real clock (`excludeTestServices`) adds `TestConsole.layer`
 * to read what the runs printed.
 */
export const GATE_SERVICES = Layer.merge(NodeServices.layer, Digest.layerWebCrypto);

/**
 * How long a test's runs and awaits sleep between looks.
 */
const TEST_POLL_MILLIS = '50';

/**
 * Runs an effect with its gate runs kept in the given store folder, looking every 50 milliseconds.
 */
export const inGateStore = (store: string) => {
  return <Success, Failure, Requirements>(effect: Effect.Effect<Success, Failure, Requirements>) => {
    return Effect.provideService(
      effect,
      ConfigProvider.ConfigProvider,
      ConfigProvider.fromUnknown({
        HARNESS_KIT_GATE_DIR: store,
        HARNESS_KIT_GATE_POLL_MILLIS: TEST_POLL_MILLIS,
      }),
    );
  };
};

/**
 * A run of `sh -c` with the given script as gate `test` in the given folder, a minute's time limit, not exclusive,
 * with the given changes.
 */
export const shellGate = (cwd: string, script: string, changes: Partial<GateRequest> = {}): GateRequest => {
  return {
    command: ['sh', '-c', script],
    cwd,
    exclusive: false,
    name: GateNameSchema.make('test'),
    timeout: Duration.minutes(1),
    ...changes,
  };
};

/**
 * The files below the store's `runs/` whose names start with the gate's name and end with the given suffix, sorted.
 */
export const runFilesNamed = Effect.fn('runFilesNamed')(function* (store: string, name: string, suffix: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const names = yield* fileSystem.readDirectory(path.join(store, 'runs'));

  return pipe(
    names,
    Array.filter((file) => {
      return pipe(file, String.startsWith(`${name}.`)) && pipe(file, String.endsWith(suffix));
    }),
    Array.sort(String.Order),
    Array.map((file) => {
      return path.join(store, 'runs', file);
    }),
  );
});

/**
 * The path of the first file of the gate's runs with the given suffix; fails while there is none, also before the
 * store's `runs/` exists.
 */
const firstRunFile = Effect.fn('firstRunFile')(function* (store: string, name: string, suffix: string) {
  const files = yield* runFilesNamed(store, name, suffix).pipe(
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeed(Array.empty<string>());
    }),
  );

  return yield* Effect.fromOption(Array.head(files));
});

/**
 * How long a test waits for a run to write a file before it fails: far longer than a loaded machine takes to start a
 * command, and shorter than a case's time limit, so a run that died fails naming the file.
 */
const RUN_FILE_WAIT = Duration.seconds(10);

/**
 * The path of the first file of the gate's runs with the given suffix, once a run has written it: looks every 50
 * milliseconds, so a test waits for what a loaded machine writes late instead of sleeping a fixed time, and fails
 * naming the file after {@link RUN_FILE_WAIT}.
 */
export const awaitRunFile = Effect.fn('awaitRunFile')(function* (store: string, name: string, suffix: string) {
  return yield* firstRunFile(store, name, suffix).pipe(
    Effect.retry({
      schedule: Schedule.spaced(Duration.millis(50)).pipe(
        Schedule.upTo({
          duration: RUN_FILE_WAIT,
        }),
      ),
      while: Cause.isNoSuchElementError,
    }),
    Effect.catchTag('NoSuchElementError', () => {
      return Effect.fail(new Cause.NoSuchElementError(`No run of ${name} wrote a ${suffix} file in ${store} within ${Duration.format(RUN_FILE_WAIT)}.`));
    }),
  );
});

/**
 * Waits until the gate's run has started its command, which its group file shows: a run that started holds its lock.
 */
export const awaitStarted = (store: string, name: string) => {
  return Effect.asVoid(awaitRunFile(store, name, '.group'));
};

/**
 * The text of the only file of the gate's runs with the given suffix (`.exit`, `.log`).
 */
export const onlyRunFile = Effect.fn('onlyRunFile')(function* (store: string, name: string, suffix: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const files = yield* runFilesNamed(store, name, suffix);
  const file = yield* Effect.fromOption(Array.head(files));

  return yield* fileSystem.readFileString(file);
});

/**
 * The entries of the store's `locks/`.
 */
export const locksIn = Effect.fn('locksIn')(function* (store: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readDirectory(path.join(store, 'locks')).pipe(
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeed(Array.empty<string>());
    }),
  );
});

/**
 * Whether the process group with the given id still lives.
 */
export const isGroupAlive = Effect.fn('isGroupAlive')(function* (group: number) {
  const run = yield* runProcess(
    ChildProcess.make('sh', ['-c', 'kill -s 0 -- "-$1" 2>/dev/null', 'test', `${group}`], {
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );

  return run.exitCode === 0;
});

/**
 * The process group of the only run of the gate, from its group file.
 */
export const groupOfRun = Effect.fn('groupOfRun')(function* (store: string, name: string) {
  const text = yield* onlyRunFile(store, name, '.group');

  return yield* Effect.fromOption(pidOf(text));
});

/**
 * The process group of the test's own process, which lives while the test runs: a group a dead runner's command could
 * have left behind.
 */
export const ownGroup = Effect.gen(function* () {
  const run = yield* runProcess(
    ChildProcess.make('sh', ['-c', 'ps -o pgid= -p "$PPID"'], {
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );

  return yield* Effect.fromOption(pidOf(run.stdout));
});

/**
 * A process id no process has.
 */
export const DEAD_PID = 2_147_483_646;

/**
 * The lines the test's console printed, as text.
 */
export const printedLines = Effect.map(
  TestConsole.logLines,
  Array.map((line) => {
    return Inspectable.toStringUnknown(line);
  }),
);

/**
 * Whether a list of lines holds the first given text before the second.
 */
export const printedBefore = (lines: readonly string[], first: string, second: string) => {
  const firstAt = Array.findFirstIndex(lines, String.includes(first));
  const secondAt = Array.findFirstIndex(lines, String.includes(second));

  return Option.exists(Option.all([firstAt, secondAt]), ([firstIndex, secondIndex]) => {
    return firstIndex < secondIndex;
  });
};

/**
 * A working copy: a folder with a `.git` and a subfolder.
 */
const WORKING_COPY = {
  '.git/HEAD': 'ref: refs/heads/main\n',
  'packages/app/README.md': 'app\n',
};

/**
 * A gate store and a working copy, both removed with the test's scope.
 */
export const storeAndCopy = Effect.gen(function* () {
  const store = yield* temporaryDirectory({});
  const copy = yield* temporaryDirectory(WORKING_COPY);

  return {
    copy,
    store,
  };
});

/**
 * Another working copy, removed with the test's scope.
 */
export const otherCopy = temporaryDirectory(WORKING_COPY);

/**
 * Whether a failure names an exit code.
 */
const isCommandExited = Schema.is(CommandExited);

/**
 * The exit code a run ended with: 0 for success, else the code its `CommandExited` names.
 */
export const exitCodeOf = <Failure, Requirements>(run: Effect.Effect<void, Failure, Requirements>) => {
  return run.pipe(
    Effect.as(0),
    Effect.catchIf(isCommandExited, (failure) => {
      return Effect.succeed(failure.exitCode);
    }),
  );
};
