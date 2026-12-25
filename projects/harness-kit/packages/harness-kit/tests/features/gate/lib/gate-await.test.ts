import { assert, layer } from '@effect/vitest';
import { printedText, temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, Fiber, FileSystem, Function, Layer, Option, Path, pipe, String } from 'effect';
import { TestConsole } from 'effect/testing';

import { awaitGateCall } from '#src/features/gate/lib/gate-await.ts';
import { runGate } from '#src/features/gate/lib/gate-run.ts';
import { awaitRunFile, DEAD_PID, GATE_SERVICES, inGateStore, ownGroup, printedLines, shellGate } from '#tests/helpers/gate-runs.ts';
import { withRunawayWall } from '#tests/helpers/stepped-clock.ts';

/**
 * The exit code an await ended with: 0 for success, else the code its failure names.
 */
const awaitCode = (store: string, target: string, limit: Option.Option<string>) => {
  return awaitGateCall(target, limit).pipe(
    inGateStore(store),
    Effect.as(0),
    Effect.catchTags({
      CommandExited: (failure) => {
        return Effect.succeed(failure.exitCode);
      },
      GateRunInvalid: () => {
        return Effect.succeed(2);
      },
    }),
  );
};

/**
 * Starts a run of the given script in the background and returns its fiber and the path of its record once its command
 * started.
 */
const startRun = Effect.fn('startRun')(function* (store: string, script: string) {
  const copy = yield* temporaryDirectory({});
  const fiber = yield* runGate(shellGate(copy, script)).pipe(inGateStore(store), Effect.ignore, Effect.forkChild);
  const groupFile = yield* awaitRunFile(store, 'test', '.group');

  return {
    fiber,
    record: pipe(groupFile, String.replace(/\.group$/u, '.exit')),
  };
});

/**
 * A run that was started and whose runner is gone without a record, its command's group as given.
 */
const lostRun = Effect.fn('lostRun')(function* (store: string, group: Option.Option<number>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const runs = path.join(store, 'runs');
  const base = path.join(runs, `test.20261130T205137123.${DEAD_PID}`);

  yield* fileSystem.makeDirectory(runs, {
    recursive: true,
  });

  yield* fileSystem.writeFileString(`${base}.pid`, `${DEAD_PID}\n`);

  yield* Option.match(group, {
    onNone: Function.constant(Effect.void),
    onSome: (id) => {
      return fileSystem.writeFileString(`${base}.group`, `${id}\n`);
    },
  });

  return `${base}.exit`;
});

layer(Layer.merge(GATE_SERVICES, TestConsole.layer), {
  buildPerTest: true,
  excludeTestServices: true,
})('Gate await', (it) => {
  it.effect('an await keeps to its limit while the time of day jumps ahead, and waits until the run ends', () => {
    return Effect.gen(function* () {
      const store = yield* temporaryDirectory({});
      const { fiber, record } = yield* startRun(store, 'sleep 0.5');
      const code = yield* withRunawayWall(awaitCode(store, record, Option.none()));

      yield* Fiber.join(fiber);

      assert.strictEqual(code, 0);
    });
  });

  it.effect('an await that ends first says the run still runs and exits 75', () => {
    return Effect.gen(function* () {
      const store = yield* temporaryDirectory({});
      const { fiber, record } = yield* startRun(store, 'sleep 3');
      const code = yield* awaitCode(store, record, Option.some('1'));
      const lines = yield* printedLines;

      yield* Fiber.interrupt(fiber);

      assert.strictEqual(code, 75);
      assert.include(lines, 'harness-kit gate: still running after 1s');
    });
  });

  it.effect('an await exits as the run did', () => {
    return Effect.gen(function* () {
      const store = yield* temporaryDirectory({});
      const { fiber, record } = yield* startRun(store, 'sleep 1; exit 4');
      const code = yield* awaitCode(store, record, Option.none());

      yield* Fiber.join(fiber);

      const again = yield* awaitCode(store, record, Option.none());
      const lines = yield* printedLines;

      assert.strictEqual(code, 4);
      assert.strictEqual(again, 4);
      assert.include(lines, 'harness-kit gate: exited 4');
    });
  });

  it.effect('an await takes the run id a queued line names', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const store = yield* temporaryDirectory({});
      const { fiber, record } = yield* startRun(store, 'true');
      const runId = path.basename(record, '.exit');

      yield* Fiber.join(fiber);

      const bare = yield* awaitCode(store, runId, Option.none());
      const named = yield* awaitCode(store, `${runId}.exit`, Option.none());

      assert.strictEqual(bare, 0);
      assert.strictEqual(named, 0);
    });
  });

  it.effect('an await notices a run that ended without a record', () => {
    return Effect.gen(function* () {
      const store = yield* temporaryDirectory({});
      const record = yield* lostRun(store, Option.none());
      const code = yield* awaitCode(store, record, Option.none());
      const lines = yield* printedLines;

      assert.strictEqual(code, 125);
      assert.include(lines, 'harness-kit gate: ended without a record');
    });
  });

  it.effect('an await names the process group a run without a record left running', () => {
    return Effect.gen(function* () {
      const store = yield* temporaryDirectory({});
      const group = yield* ownGroup;
      const record = yield* lostRun(store, Option.some(group));
      const code = yield* awaitCode(store, record, Option.none());
      const lines = yield* printedLines;

      assert.strictEqual(code, 125);
      assert.include(lines, `harness-kit gate: ended without a record, and its command still runs as process group ${group}`);
    });
  });

  it.effect('an await of a run that was never started exits 2', () => {
    return Effect.gen(function* () {
      const store = yield* temporaryDirectory({});
      const unknown = yield* awaitCode(store, 'test.1.2', Option.none());
      const empty = yield* awaitCode(store, '.exit', Option.none());
      const errors = yield* TestConsole.errorLines;

      assert.strictEqual(unknown, 2);
      assert.strictEqual(empty, 2);
      assert.include(printedText(errors), 'no run started as test.1.2');
    });
  });

  it.effect('an await with a --for that is no whole number of seconds exits 2', () => {
    return Effect.gen(function* () {
      const store = yield* temporaryDirectory({});
      const code = yield* awaitCode(store, 'test.1.2', Option.some('soon'));

      assert.strictEqual(code, 2);
    });
  });

  it.effect('a record the kit did not write is answered with 125', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const store = yield* temporaryDirectory({});
      const record = yield* lostRun(store, Option.none());

      yield* fileSystem.writeFileString(record, 'passed\n');

      const code = yield* awaitCode(store, record, Option.none());

      assert.strictEqual(code, 125);
    });
  });
});
