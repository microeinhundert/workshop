import { assert, layer } from '@effect/vitest';
import { Duration, Effect, Fiber, Layer } from 'effect';
import { TestConsole } from 'effect/testing';

import { runGate } from '#src/features/gate/lib/gate-run.ts';
import { awaitStarted, exitCodeOf, GATE_SERVICES, groupOfRun, inGateStore, isGroupAlive, isPrintedBefore, locksIn, onlyRunFile, printedLines, runFilesNamed, shellGate, storeAndCopy } from '#tests/helpers/gate-runs.ts';

layer(Layer.merge(GATE_SERVICES, TestConsole.layer), {
  buildPerTest: true,
  excludeTestServices: true,
})('Gate run', (it) => {
  it.effect('a passing command exits 0, records exited 0 and leaves its output in the log', () => {
    return Effect.gen(function* () {
      const { copy, store } = yield* storeAndCopy;
      const code = yield* exitCodeOf(runGate(shellGate(copy, 'echo checked')).pipe(inGateStore(store)));
      const record = yield* onlyRunFile(store, 'test', '.exit');
      const log = yield* onlyRunFile(store, 'test', '.log');

      assert.strictEqual(code, 0);
      assert.strictEqual(record, 'exited 0\n');
      assert.strictEqual(log, 'checked\n');
    });
  });

  it.effect('a command that exits 3 exits 3 and records exited 3', () => {
    return Effect.gen(function* () {
      const { copy, store } = yield* storeAndCopy;
      const code = yield* exitCodeOf(runGate(shellGate(copy, 'exit 3')).pipe(inGateStore(store)));
      const record = yield* onlyRunFile(store, 'test', '.exit');

      assert.strictEqual(code, 3);
      assert.strictEqual(record, 'exited 3\n');
    });
  });

  it.effect('a command a signal kills exits 128+N and records died (signal N)', () => {
    return Effect.gen(function* () {
      const { copy, store } = yield* storeAndCopy;
      const code = yield* exitCodeOf(runGate(shellGate(copy, 'kill -9 $$')).pipe(inGateStore(store)));
      const record = yield* onlyRunFile(store, 'test', '.exit');

      assert.strictEqual(code, 137);
      assert.strictEqual(record, 'died (signal 9)\n');
    });
  });

  it.effect('a command that does not exist is a failed run, not a hang', () => {
    return Effect.gen(function* () {
      const { copy, store } = yield* storeAndCopy;

      const code = yield* exitCodeOf(
        runGate(
          shellGate(copy, '', {
            command: ['harness-kit-no-such-command'],
          }),
        ).pipe(inGateStore(store)),
      );

      const record = yield* onlyRunFile(store, 'test', '.exit');

      assert.strictEqual(code, 127);
      assert.strictEqual(record, 'exited 127\n');
    });
  });

  it.effect('a command that outlasts its time limit exits 124, records timeout, and it and its children are stopped', () => {
    return Effect.gen(function* () {
      const { copy, store } = yield* storeAndCopy;

      const code = yield* exitCodeOf(
        runGate(
          shellGate(copy, 'sleep 30 & sleep 30', {
            timeout: Duration.seconds(1),
          }),
        ).pipe(inGateStore(store)),
      );

      const record = yield* onlyRunFile(store, 'test', '.exit');
      const group = yield* groupOfRun(store, 'test');
      const alive = yield* isGroupAlive(group);

      assert.strictEqual(code, 124);
      assert.strictEqual(record, 'timeout\n');
      assert.isFalse(alive);
    });
  });

  it.effect('two runs of the same gate get distinct records and logs', () => {
    return Effect.gen(function* () {
      const { copy, store } = yield* storeAndCopy;

      yield* runGate(shellGate(copy, 'true')).pipe(inGateStore(store));
      yield* runGate(shellGate(copy, 'true')).pipe(inGateStore(store));

      const records = yield* runFilesNamed(store, 'test', '.exit');
      const logs = yield* runFilesNamed(store, 'test', '.log');

      assert.lengthOf(records, 2);
      assert.lengthOf(logs, 2);
    });
  });

  it.effect('a run names its log and record before it starts', () => {
    return Effect.gen(function* () {
      const { copy, store } = yield* storeAndCopy;

      yield* runGate(shellGate(copy, 'true')).pipe(inGateStore(store));

      const lines = yield* printedLines;

      assert.match(lines[0] ?? '', /^harness-kit gate: test · log .+\.log · record .+\.exit$/u);
      assert.isTrue(isPrintedBefore(lines, '· record', 'test started'));
      assert.strictEqual(lines.at(-1), 'harness-kit gate: test exited 0');
    });
  });

  it.effect('without --exclusive no lock is taken', () => {
    return Effect.gen(function* () {
      const { copy, store } = yield* storeAndCopy;

      yield* runGate(shellGate(copy, 'true')).pipe(inGateStore(store));

      const locks = yield* locksIn(store);

      assert.deepStrictEqual(locks, []);
    });
  });

  it.effect('a stopped run stops its command and records stopped (signal 15)', () => {
    return Effect.gen(function* () {
      const { copy, store } = yield* storeAndCopy;

      const run = yield* runGate(
        shellGate(copy, 'sleep 30', {
          exclusive: true,
        }),
      ).pipe(inGateStore(store), Effect.forkChild);

      yield* awaitStarted(store, 'test');
      yield* Fiber.interrupt(run);

      const record = yield* onlyRunFile(store, 'test', '.exit');
      const group = yield* groupOfRun(store, 'test');
      const alive = yield* isGroupAlive(group);
      const locks = yield* locksIn(store);

      assert.strictEqual(record, 'stopped (signal 15)\n');
      assert.isFalse(alive);
      assert.deepStrictEqual(locks, []);
    });
  });

  it.effect('a run stopped before its command started still records stopped (signal 15) and frees the lock', () => {
    return Effect.gen(function* () {
      const { copy, store } = yield* storeAndCopy;

      const run = yield* runGate(
        shellGate(copy, 'sleep 30', {
          exclusive: true,
        }),
      ).pipe(inGateStore(store), Effect.forkChild);

      yield* Effect.yieldNow;
      yield* Fiber.interrupt(run);

      const record = yield* onlyRunFile(store, 'test', '.exit');
      const groups = yield* runFilesNamed(store, 'test', '.group');
      const locks = yield* locksIn(store);

      assert.strictEqual(record, 'stopped (signal 15)\n');
      assert.deepStrictEqual(groups, []);
      assert.deepStrictEqual(locks, []);
    });
  });

  it.effect('the run’s output goes to the log, not to the runner’s output', () => {
    return Effect.gen(function* () {
      const { copy, store } = yield* storeAndCopy;

      yield* runGate(shellGate(copy, 'echo out; echo err >&2')).pipe(inGateStore(store));

      const log = yield* onlyRunFile(store, 'test', '.log');
      const lines = yield* TestConsole.logLines;

      assert.strictEqual(log, 'out\nerr\n');
      assert.notInclude(lines, 'out');
    });
  });
});
