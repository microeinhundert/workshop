import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, FileSystem, Option } from 'effect';

import { encodeAnswer } from '#src/features/hook/model/claude-code/hook-answer-codec.ts';
import { reusePid, runningCommands } from '#tests/helpers/keep-awake-processes.ts';
import { CAFFEINATE, keepAwakeWorld, OPTIONS, promptIn, recordedPid, stopIn } from '#tests/helpers/keep-awake-world.ts';
import { SESSION_STATE_LAYER, withEnvironment } from '#tests/helpers/session-state.ts';

layer(SESSION_STATE_LAYER)('keepAwakePolicy release', (it) => {
  it.effect('a stop releases the keep-awake process and removes the PID file, and prints nothing', () => {
    return Effect.gen(function* () {
      const world = yield* keepAwakeWorld(['caffeinate'], OPTIONS);

      yield* world.dispatch(promptIn(world.root, 'session-1'), []);
      const verdict = yield* world.dispatch(stopIn(world.root, 'session-1'), []);
      const seen = yield* world.observe('session-1');
      const printed = yield* encodeAnswer('Stop', verdict);

      assert.deepStrictEqual([seen.record, seen.running, printed], [Option.none(), [], Option.none()]);
    }).pipe(withEnvironment({}));
  });

  it.effect('a stop of a session that holds no keep-awake process is silent', () => {
    return Effect.gen(function* () {
      const world = yield* keepAwakeWorld([], OPTIONS);

      const verdict = yield* world.dispatch(stopIn(world.root, 'session-1'), []);
      const seen = yield* world.observe('session-1');
      const printed = yield* encodeAnswer('Stop', verdict);

      assert.deepStrictEqual([seen.record, printed], [Option.none(), Option.none()]);
    }).pipe(withEnvironment({}));
  });

  it.effect('a recorded PID that another program now has is left alive, and the PID file is cleaned', () => {
    return Effect.gen(function* () {
      const world = yield* keepAwakeWorld(['caffeinate'], OPTIONS);

      yield* world.dispatch(promptIn(world.root, 'session-1'), []);
      yield* reusePid(world.table, 100, Option.some('vim notes.txt'));
      yield* world.dispatch(stopIn(world.root, 'session-1'), []);
      const seen = yield* world.observe('session-1');

      assert.deepStrictEqual(seen, {
        record: Option.none(),
        running: [[100, 'vim notes.txt']],
      });
    }).pipe(withEnvironment({}));
  });

  it.effect('a recorded PID that another session’s keep-awake process got later is left alive', () => {
    return Effect.gen(function* () {
      const world = yield* keepAwakeWorld(['caffeinate'], OPTIONS);

      yield* world.dispatch(promptIn(world.root, 'session-1'), []);
      yield* reusePid(world.table, 100, Option.some(CAFFEINATE));
      yield* world.dispatch(promptIn(world.root, 'session-1'), []);
      const seen = yield* world.observe('session-1');

      assert.deepStrictEqual(seen.running, [
        [100, CAFFEINATE],
        [101, CAFFEINATE],
      ]);
    }).pipe(withEnvironment({}));
  });

  it.effect('a PID file whose process is gone is removed', () => {
    return Effect.gen(function* () {
      const world = yield* keepAwakeWorld(['caffeinate'], OPTIONS);

      yield* world.dispatch(promptIn(world.root, 'session-1'), []);
      yield* reusePid(world.table, 100, Option.none());
      yield* world.dispatch(stopIn(world.root, 'session-1'), []);
      const seen = yield* world.observe('session-1');

      assert.deepStrictEqual(seen.record, Option.none());
    }).pipe(withEnvironment({}));
  });

  it.effect('a concurrent session’s keep-awake process survives this session’s release', () => {
    return Effect.gen(function* () {
      const world = yield* keepAwakeWorld(['caffeinate'], OPTIONS);

      yield* world.dispatch(promptIn(world.root, 'session-1'), []);
      yield* world.dispatch(promptIn(world.root, 'session-2'), []);
      yield* world.dispatch(stopIn(world.root, 'session-1'), []);
      const seen = yield* world.observe('session-2');

      assert.deepStrictEqual(seen.running, [[101, CAFFEINATE]]);
      assert.deepStrictEqual(recordedPid(seen), Option.some(101));
    }).pipe(withEnvironment({}));
  });

  it.effect('a PID file that is no record is removed without stopping anything', () => {
    return Effect.gen(function* () {
      const world = yield* keepAwakeWorld(['caffeinate'], OPTIONS);
      const fileSystem = yield* FileSystem.FileSystem;
      const pidFile = `${world.root}/.git/harness-kit/session-1/keep-awake`;

      yield* world.dispatch(promptIn(world.root, 'session-1'), []);
      yield* fileSystem.writeFileString(pidFile, '100');
      yield* world.dispatch(stopIn(world.root, 'session-1'), []);
      const seen = yield* world.observe('session-1');
      const left = yield* fileSystem.exists(pidFile);

      assert.deepStrictEqual(seen.running, [[100, CAFFEINATE]]);
      assert.isFalse(left);
    }).pipe(withEnvironment({}));
  });

  it.effect('a symbolic link planted at the PID file is refused, never written through, and nothing is started', () => {
    return Effect.gen(function* () {
      const world = yield* keepAwakeWorld(['caffeinate'], OPTIONS);
      const fileSystem = yield* FileSystem.FileSystem;
      const target = yield* temporaryDirectory();

      yield* fileSystem.makeDirectory(`${world.root}/.git/harness-kit/session-1`, {
        recursive: true,
      });
      yield* fileSystem.symlink(`${target}/planted`, `${world.root}/.git/harness-kit/session-1/keep-awake`);
      const verdict = yield* world.dispatch(promptIn(world.root, 'session-1'), []);
      const written = yield* fileSystem.exists(`${target}/planted`);
      const running = yield* runningCommands(world.table);

      assert.isTrue(Array.every([verdict.denial, verdict.stopBlock], Option.isNone));
      assert.isFalse(written);
      assert.deepStrictEqual(running, []);
    }).pipe(withEnvironment({}));
  });
});
