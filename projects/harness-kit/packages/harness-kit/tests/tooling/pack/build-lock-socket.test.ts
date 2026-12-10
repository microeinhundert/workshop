import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { printedBy } from '@microeinhundert/test-kit/features/logs/lib/console-output.ts';
import { structuredLogs } from '@microeinhundert/test-kit/features/logs/lib/structured-logs.ts';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Clock, Duration, Effect, Exit, Fiber, FileSystem, Inspectable, Layer, Option, Path, Ref, References, Schedule } from 'effect';
import { Digest } from 'effect/crypto';
import { ChildProcess } from 'effect/process';
import { TestConsole } from 'effect/testing';

import { canBindAbstractSocketNames } from '#tests/helpers/abstract-socket-names.ts';
import { guarded } from '#tooling/pack/build-lock-guard.ts';
import { bindName, bindRefusal, socketName, underSocketMutex } from '#tooling/pack/build-lock-socket.ts';

/**
 * How long a holder that was ended may take to let go of the mutex: the system does it when the process ends, so a few
 * seconds are for a loaded machine.
 */
const RELEASED_WITHIN = Duration.seconds(5);

/**
 * How long a test waits for a process it started to hold the mutex.
 */
const HELD_WITHIN = Duration.seconds(30);

/**
 * How long a test that starts a process may take.
 */
const PROCESS_TEST = Duration.toMillis(Duration.seconds(60));

/**
 * The socket name of `/work/checkout`, fixed: a change of the name makes runs of two versions miss each other's mutex.
 */
const EXPECTED_NAME = '\u0000harness-kit-build-lock-b0413587c248573032bbc860a95ae824';

/**
 * What a nested run of the mutex answers, and whether its attempt ran.
 */
const nested = Effect.fn('nested')(function* (root: string) {
  const ran = yield* Ref.make(false);
  const taken = yield* underSocketMutex(root, Ref.set(ran, true).pipe(Effect.as(true)));

  return {
    ran: yield* Ref.get(ran),
    taken,
  };
});

/**
 * Starts a process that holds the mutex of the checkout until it is ended, and waits until it does. Gives the fiber of
 * the process: interrupting it ends the process.
 */
const startHolder = Effect.fn('startHolder')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* temporaryDirectory();
  const ready = path.join(folder, 'ready');
  const holder = path.join(import.meta.dirname, '..', '..', 'helpers', 'build-lock-socket-holder.ts');

  const command = ChildProcess.make('node', [holder], {
    env: {
      HOLD_READY: ready,
      HOLD_ROOT: root,
    },
    extendEnv: true,
    forceKillAfter: PROCESS_GRACE,
    stdin: 'ignore',
  });

  const fiber = yield* command.pipe(runProcess, Effect.forkChild);

  yield* fileSystem.exists(ready).pipe(
    Effect.repeat({
      schedule: Schedule.spaced(Duration.millis(50)),
      until: (there) => {
        return there;
      },
    }),
    Effect.timeout(HELD_WITHIN),
  );

  return fiber;
});

/**
 * How long a retry of the effect takes to see it answer as taken, in milliseconds; none where it never did within
 * {@link RELEASED_WITHIN}.
 */
const untilTaken = Effect.fn('untilTaken')(function* <Failure, Services>(attempt: Effect.Effect<boolean, Failure, Services>) {
  const started = yield* Clock.currentTimeMillis;

  const taken = yield* attempt.pipe(
    Effect.repeat({
      schedule: Schedule.spaced(Duration.millis(20)),
      until: (answer) => {
        return answer;
      },
    }),
    Effect.timeoutOption(RELEASED_WITHIN),
  );

  const ended = yield* Clock.currentTimeMillis;

  return Option.as(taken, ended - started);
});

// A live clock, since the tests wait for a process on it. A test that holds the mutex skips where the system binds no
// abstract socket name (macOS), since there the mutex steps aside for the folder protocol and nothing holds it.
layer(Layer.mergeAll(NodeServices.layer, Digest.layerWebCrypto, structuredLogs, TestConsole.layer), {
  excludeTestServices: true,
})('The socket mutex of the build lock', (it) => {
  it.effect('names the socket by the SHA-256 digest of the path, the same name for the same path in every version', () => {
    return Effect.gen(function* () {
      const name = yield* socketName('/work/checkout');

      assert.strictEqual(name, EXPECTED_NAME);
    });
  });

  it.effect('goes on without the mutex where the bind is refused for another reason than a name in use, and logs a warning with the code', () => {
    return Effect.gen(function* () {
      const printed = yield* printedBy(bindName('/no/such/folder/harness-kit.sock').pipe(Effect.scoped));
      const text = Inspectable.toStringUnknown(printed.logLines);

      assert.isTrue(printed.value);
      assert.include(text, 'build_lock_socket_unavailable');
      assert.match(text, /"problem": ".*E[A-Z]+/u);
    });
  });

  it.effect('goes on without the mutex and without a warning where the system binds no abstract name (EINVAL, as on macOS)', () => {
    return Effect.gen(function* () {
      // The debug line shows only where the log level lets it through, which no build lowers it to.
      const printed = yield* printedBy(
        bindRefusal({
          code: 'EINVAL',
        }).pipe(Effect.provideService(References.MinimumLogLevel, 'Debug')),
      );

      const text = Inspectable.toStringUnknown(printed.logLines);

      assert.isTrue(printed.value);
      assert.notInclude(text, 'build_lock_socket_unavailable');
      assert.include(text, 'build_lock_socket_unsupported');
    });
  });

  it.effect('warns of a bind refused for another reason than a name in use or no abstract names, with its code', () => {
    return Effect.gen(function* () {
      const printed = yield* printedBy(
        bindRefusal({
          code: 'EACCES',
        }),
      );

      const text = Inspectable.toStringUnknown(printed.logLines);

      assert.isTrue(printed.value);
      assert.include(text, 'build_lock_socket_unavailable');
      assert.match(text, /"problem": ".*EACCES/u);
    });
  });

  it.effect('runs the attempt and answers what it answers, again and again, as it lets go each time', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();
      const first = yield* underSocketMutex(root, Effect.succeed(true));
      const second = yield* underSocketMutex(root, Effect.succeed(false));

      assert.isTrue(first);
      assert.isFalse(second);
    });
  });

  it.effect.skipIf(!canBindAbstractSocketNames())('does not run an attempt while the same checkout’s mutex is held, and answers that it was not taken', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      const inside = yield* underSocketMutex(
        root,
        nested(root).pipe(
          Effect.map(({ ran, taken }) => {
            return !taken && !ran;
          }),
        ),
      );

      assert.isTrue(inside);
    });
  });

  it.effect('does not hold two checkouts against each other', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();
      const other = yield* temporaryDirectory();

      const inside = yield* underSocketMutex(
        root,
        nested(other).pipe(
          Effect.map(({ ran, taken }) => {
            return taken && ran;
          }),
        ),
      );

      assert.isTrue(inside);
    });
  });

  it.effect('lets go where the attempt fails', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();
      const failed = yield* Effect.exit(underSocketMutex(root, Effect.fail('broken')));
      const again = yield* underSocketMutex(root, Effect.succeed(true));

      assert.deepStrictEqual(Exit.findErrorOption(failed), Option.some('broken'));
      assert.isTrue(again);
    });
  });

  it.effect.skipIf(!canBindAbstractSocketNames())(
    'is held against others while a process holds it, and released the moment that process is ended',
    () => {
      return Effect.gen(function* () {
        const root = yield* temporaryDirectory();
        const holder = yield* startHolder(root);
        const whileHeld = yield* nested(root);

        assert.isFalse(whileHeld.taken);
        assert.isFalse(whileHeld.ran);

        yield* Fiber.interrupt(holder);

        const released = yield* untilTaken(
          nested(root).pipe(
            Effect.map(({ taken }) => {
              return taken;
            }),
          ),
        );

        assert.isTrue(Option.isSome(released));
      });
    },
    PROCESS_TEST,
  );

  it.effect.skipIf(!canBindAbstractSocketNames())(
    'keeps the take-over guard from a run while another process holds the mutex, and gives it once that one is ended',
    () => {
      return Effect.gen(function* () {
        const root = yield* temporaryDirectory();
        const holder = yield* startHolder(root);

        const run = {
          host: 'here',
          pid: 1,
        };

        const whileHeld = yield* guarded(root, run, Effect.void);

        assert.isTrue(Option.isNone(whileHeld));

        yield* Fiber.interrupt(holder);

        const released = yield* untilTaken(guarded(root, run, Effect.void).pipe(Effect.map(Option.isSome)));

        assert.isTrue(Option.isSome(released));
      });
    },
    PROCESS_TEST,
  );
});
