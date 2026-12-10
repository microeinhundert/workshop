import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { ownProcessId } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Clock, Duration, Effect, Fiber, FileSystem, Order, Path, Predicate, Schedule, String } from 'effect';
import { TestClock, TestConsole } from 'effect/testing';

import { buildIfMissing } from '#tooling/pack/build-if-missing.ts';

/**
 * A package whose `build` script writes the given text to standard output and `dist/built.txt`, and whose build
 * script fails instead when `fail` is set.
 */
const packageWithBuild = (fail: boolean, extra = '') => {
  const script = extra + (fail ? "console.log('vp pack found a cycle'); process.exitCode = 1;" : "console.log('vp pack wrote 12 files'); require('node:fs').mkdirSync('dist', { recursive: true }); require('node:fs').writeFileSync('dist/built.txt', 'built');");

  return temporaryDirectory({
    'build.cjs': script,
    'package.json': {
      name: 'stand-in',
      scripts: {
        build: 'node build.cjs',
      },
    },
  });
};

/**
 * A package whose `build` script takes a moment, notes each run on a line of `runs.txt` and then writes
 * `dist/built.txt` in two steps, so that a second build started meanwhile would be seen twice in the notes.
 */
const slowPackage = () => {
  const script = [
    "const fs = require('node:fs');",
    "fs.appendFileSync('runs.txt', 'run\\n');",
    "fs.mkdirSync('dist', { recursive: true });",
    "fs.writeFileSync('dist/built.txt', 'half');",
    'setTimeout(() => {',
    "  fs.writeFileSync('dist/built.txt', 'built');",
    '}, 400);',
  ];

  return temporaryDirectory({
    'build.cjs': Array.join(script, '\n'),
    'package.json': {
      name: 'stand-in',
      scripts: {
        build: 'node build.cjs',
      },
    },
  });
};

/**
 * How long a case polls for what it waits for before it fails, under vitest's 5 s limit of a case.
 */
const POLL_LIMIT = Duration.seconds(3);

/**
 * Runs the case on the live clock.
 */
const onLiveClock = <Value, Failure, Services>(program: Effect.Effect<Value, Failure, Services>) => {
  // Live clock: the build is a real child process, and a run waits for the lock on a poll of the clock.
  return TestClock.withLive(program);
};

layer(NodeServices.layer, {
  buildPerTest: true,
})('Building a package whose output is missing', (it) => {
  it.effect('builds nothing when the output is there', () => {
    return Effect.gen(function* () {
      const root = yield* packageWithBuild(true);
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      yield* fileSystem.makeDirectory(path.join(root, 'dist'));
      yield* fileSystem.writeFileString(path.join(root, 'dist', 'built.txt'), 'built');

      const built = yield* buildIfMissing(root, 'dist/built.txt');

      assert.isFalse(built);
    });
  });

  it.effect('builds when the output is missing, and tells it ran without the build output', () => {
    return Effect.gen(function* () {
      const root = yield* packageWithBuild(false);
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const built = yield* buildIfMissing(root, 'dist/built.txt');

      assert.isTrue(built);
      const written = yield* fileSystem.exists(path.join(root, 'dist', 'built.txt'));

      assert.isTrue(written);
    });
  });

  it.effect('fails with what the build wrote when it fails', () => {
    return Effect.gen(function* () {
      const root = yield* packageWithBuild(true);

      const failure = yield* Effect.flip(buildIfMissing(root, 'dist/built.txt'));

      assert.strictEqual(failure._tag, 'BuildFailed');
      assert.include(failure.message, 'vp pack found a cycle');
    });
  });

  it.effect('builds once when two runs start together, and the one that waited finds the build done', () => {
    return Effect.gen(function* () {
      const root = yield* slowPackage();
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const builds = yield* Effect.all([buildIfMissing(root, 'dist/built.txt'), buildIfMissing(root, 'dist/built.txt')], {
        concurrency: 'unbounded',
      });

      const runs = yield* fileSystem.readFileString(path.join(root, 'runs.txt'));
      const output = yield* fileSystem.readFileString(path.join(root, 'dist', 'built.txt'));

      assert.deepStrictEqual(Array.sort(builds, Order.Boolean), [false, true]);
      assert.strictEqual(String.trim(runs), 'run');
      assert.strictEqual(output, 'built');
    }).pipe(onLiveClock);
  });

  it.effect('waits for a build that is running when the output is already half there', () => {
    return Effect.gen(function* () {
      const root = yield* slowPackage();
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const output = path.join(root, 'dist', 'built.txt');

      const first = yield* Effect.forkChild(buildIfMissing(root, 'dist/built.txt'));

      yield* fileSystem.exists(output).pipe(
        Effect.repeat({
          schedule: Schedule.spaced(Duration.millis(20)),
          until: (there) => {
            return there;
          },
        }),
        Effect.timeout(POLL_LIMIT),
      );

      const second = yield* buildIfMissing(root, 'dist/built.txt');
      const text = yield* fileSystem.readFileString(output);

      yield* Fiber.join(first);

      assert.isFalse(second);
      assert.strictEqual(text, 'built');
    }).pipe(onLiveClock);
  });

  it.effect('ends a wait for another run at once when it is interrupted, after saying what it waits for', () => {
    return Effect.gen(function* () {
      const root = yield* packageWithBuild(false);
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const pid = yield* ownProcessId;

      yield* fileSystem.writeFileString(path.join(root, 'dist.lock'), `${pid}`);

      const waiting = yield* Effect.forkChild(buildIfMissing(root, 'dist/built.txt'));

      yield* TestConsole.errorLines.pipe(
        Effect.repeat({
          schedule: Schedule.spaced(Duration.millis(20)),
          until: (lines) => {
            return lines.length > 0;
          },
        }),
        Effect.timeout(POLL_LIMIT),
      );

      const started = yield* Clock.currentTimeMillis;

      yield* Fiber.interrupt(waiting);

      const ended = yield* Clock.currentTimeMillis;
      const lines = yield* TestConsole.errorLines;

      assert.isBelow(ended - started, 1000);
      assert.deepStrictEqual(lines, ["waiting for another run's build of dist/ (dist.lock)"]);
    }).pipe(onLiveClock);
  });

  it.effect('logs a takeover that keeps failing once, however many polls it fails', () => {
    return Effect.gen(function* () {
      const root = yield* packageWithBuild(false);
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      // A folder where the lock should be a file: reading it fails on every poll.
      yield* fileSystem.makeDirectory(path.join(root, 'dist.lock'));

      const waiting = yield* Effect.forkChild(buildIfMissing(root, 'dist/built.txt'));

      yield* TestConsole.errorLines.pipe(
        Effect.repeat({
          schedule: Schedule.spaced(Duration.millis(20)),
          until: (lines) => {
            return lines.length > 0;
          },
        }),
        Effect.timeout(POLL_LIMIT),
      );

      // Live clock: a few polls of 100 ms must fail before the count means anything.
      yield* Effect.sleep(Duration.millis(600));
      yield* Fiber.interrupt(waiting);

      const logged = yield* TestConsole.logLines;

      assert.lengthOf(
        Array.filter(logged, (line) => {
          return Predicate.isString(line) && String.includes(line, 'build_lock_take_over_failed');
        }),
        1,
      );
    }).pipe(onLiveClock);
  });

  it.effect('leaves a lock that names another run alone when its own build ends', () => {
    return Effect.gen(function* () {
      const root = yield* packageWithBuild(false, "require('node:fs').writeFileSync('dist.lock', '4242');");
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      yield* buildIfMissing(root, 'dist/built.txt');

      const left = yield* fileSystem.readFileString(path.join(root, 'dist.lock'));

      assert.strictEqual(left, '4242');
    }).pipe(onLiveClock);
  });

  it.effect('rebuilds over a half-written output when it takes over a stale lock', () => {
    return Effect.gen(function* () {
      const root = yield* packageWithBuild(false);
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      yield* fileSystem.makeDirectory(path.join(root, 'dist'));
      yield* fileSystem.writeFileString(path.join(root, 'dist', 'built.txt'), 'half');
      yield* fileSystem.writeFileString(path.join(root, 'dist.lock'), '999999999');

      const built = yield* buildIfMissing(root, 'dist/built.txt');
      const text = yield* fileSystem.readFileString(path.join(root, 'dist', 'built.txt'));

      assert.isTrue(built);
      assert.strictEqual(text, 'built');
    }).pipe(onLiveClock);
  });

  it.effect('takes over the lock of a run that is gone and builds', () => {
    return Effect.gen(function* () {
      const root = yield* packageWithBuild(false);
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      yield* fileSystem.writeFileString(path.join(root, 'dist.lock'), '999999999');

      const built = yield* buildIfMissing(root, 'dist/built.txt');
      const left = yield* fileSystem.exists(path.join(root, 'dist.lock'));

      assert.isTrue(built);
      assert.isFalse(left);
    }).pipe(onLiveClock);
  });

  it.effect('leaves no lock behind when the build fails', () => {
    return Effect.gen(function* () {
      const root = yield* packageWithBuild(true);
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      yield* Effect.exit(buildIfMissing(root, 'dist/built.txt'));

      const left = yield* fileSystem.exists(path.join(root, 'dist.lock'));

      assert.isFalse(left);
    });
  });
});
