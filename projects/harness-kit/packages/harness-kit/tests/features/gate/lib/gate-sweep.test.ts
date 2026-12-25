import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, FileSystem, Path, pipe, Ref, Result, String } from 'effect';
import { TestClock } from 'effect/testing';

import { lockOf, openStore, runFilesIn } from '#src/features/gate/api/gate-store.ts';
import { sweepRuns } from '#src/features/gate/lib/gate-sweep.ts';
import { RunIdSchema } from '#src/features/gate/model/gate-run-id.ts';
import { DEAD_PID, GATE_SERVICES, inGateStore } from '#tests/helpers/gate-runs.ts';

/**
 * The moment the cases run at, in epoch milliseconds (2026-06-01), which lies before every time the file system gives
 * an entry by itself.
 */
const NOW = 1_780_272_000_000;

/**
 * The id of a run of the given gate whose runner is gone.
 */
const runOf = (name: string) => {
  return RunIdSchema.make(`${name}.20260501T205137123.${DEAD_PID}`);
};

/**
 * A file of a run.
 */
type RunFile = 'exit' | 'group' | 'log' | 'pid';

/**
 * The files of a run of a gate to write, each last modified the given number of days before {@link NOW}.
 */
interface WrittenRun {
  readonly days: number;
  readonly kinds: readonly RunFile[];
  readonly name: string;
}

/**
 * Writes the given files of a run into the folder of the runs.
 */
const runWith = Effect.fn('runWith')(function* (runs: string, { days, kinds, name }: WrittenRun) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const files = runFilesIn(path, runs, runOf(name));
  const then = Duration.toSeconds(Duration.millis(NOW - Duration.toMillis(Duration.days(days))));

  yield* Effect.forEach(
    kinds,
    (kind) => {
      return Effect.andThen(fileSystem.writeFileString(files[kind], 'text\n'), fileSystem.utimes(files[kind], then, then));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * The runs of the case: a finished one two weeks old, a newer one, one without its finish record, one whose log was
 * written yesterday and one a lock names.
 */
const RUNS: readonly WrittenRun[] = [
  {
    days: 15,
    kinds: ['pid', 'group', 'log', 'exit'],
    name: 'stale',
  },
  {
    days: 13,
    kinds: ['pid', 'log', 'exit'],
    name: 'fresh',
  },
  {
    days: 30,
    kinds: ['pid', 'log'],
    name: 'unfinished',
  },
  {
    days: 30,
    kinds: ['pid', 'exit'],
    name: 'log-written',
  },
  {
    days: 1,
    kinds: ['log'],
    name: 'log-written',
  },
  {
    days: 30,
    kinds: ['pid', 'log', 'exit'],
    name: 'held',
  },
];

/**
 * Writes {@link RUNS} into the gate store, has a lock name the run `held`, and sweeps the store; how many runs the
 * sweep removed.
 */
const sweptStore = Effect.fn('sweptStore')(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const store = yield* openStore();
  const lock = yield* lockOf(store, '/some/root');

  yield* Effect.forEach(
    RUNS,
    (run) => {
      return runWith(store.runs, run);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  yield* fileSystem.symlink(runOf('held'), lock);

  return yield* sweepRuns(store);
});

/**
 * A file system that notes every path whose information is read without following a link, in the given list.
 */
const notingLooks = (fileSystem: FileSystem.FileSystem, looked: Ref.Ref<readonly string[]>): FileSystem.FileSystem => {
  return FileSystem.FileSystem.of({
    ...fileSystem,
    lstat: (entry) => {
      return Effect.andThen(
        Ref.update(looked, (noted) => {
          return [...noted, entry];
        }),
        fileSystem.lstat(entry),
      );
    },
  });
};

layer(GATE_SERVICES)('The sweep of the gate runs', (it) => {
  it.effect('removes the files of a finished run nothing wrote for 14 days, and keeps a newer one, an unfinished one and one a lock names', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      yield* TestClock.setTime(NOW);
      const folder = yield* temporaryDirectory({});

      const removed = yield* sweptStore().pipe(inGateStore(folder));
      const left = yield* fileSystem.readDirectory(`${folder}/runs`);

      const gates = pipe(
        left,
        Array.map((name) => {
          return Array.headNonEmpty(String.split(name, '.'));
        }),
        Array.dedupe,
        Array.sort(String.Order),
      );

      assert.strictEqual(removed, 1);
      assert.deepStrictEqual(gates, ['fresh', 'held', 'log-written', 'unfinished']);
    });
  });

  it.effect('looks only at the finish record of a run whose record was written within 14 days', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      yield* TestClock.setTime(NOW);
      const folder = yield* temporaryDirectory({});
      const looked = yield* Ref.make<readonly string[]>([]);

      yield* sweptStore().pipe(inGateStore(folder), Effect.provideService(FileSystem.FileSystem, notingLooks(fileSystem, looked)));
      const noted = yield* Ref.get(looked);

      const ofFresh = pipe(
        noted,
        Array.filterMap((entry) => {
          if (!pipe(entry, String.includes('/fresh.'))) {
            return Result.failVoid;
          }

          return Result.succeed(pipe(entry, String.split('.'), Array.lastNonEmpty));
        }),
      );

      assert.deepStrictEqual(ofFresh, ['exit']);
    });
  });
});
