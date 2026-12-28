import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { failing, forkUntilSleeping, HANGING, printing, type ProcessAnswer, scriptedSpawner, type StartedProcess } from '@microeinhundert/test-kit';
import { Array, Cause, Duration, Effect, Exit, Fiber, FileSystem, Function, MutableRef, Option, Predicate, Ref } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { launcherBuilds, type LauncherSource } from '#tests/helpers/launcher-builds.ts';
import { buildFrom, servedBuilds } from '#tests/helpers/served-builds.ts';
import { BUILD_FOLDER } from '#tests/helpers/test-build.ts';

/**
 * A build that has nothing to say.
 */
const BUILT = printing('');

/**
 * How long a build may take before it is stopped.
 */
const BUILD_DEADLINE = Duration.seconds(110);

/**
 * What builds the Launchers with an answer in place of React Router's command, and the builds it was asked for so far.
 */
const scriptedBuilder = Effect.fnUntraced(function* (answer: () => ProcessAnswer) {
  const started = yield* Ref.make<readonly StartedProcess[]>([]);

  return {
    lines: Effect.map(Ref.get(started), (processes) => {
      return Array.map(processes, ({ line }) => {
        return line;
      });
    }),
    provided: Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, scriptedSpawner(started, answer)),
  };
});

/**
 * The command that builds the source.
 */
const lineOf = (source: LauncherSource) => {
  return `npx --no-install react-router build ${source}`;
};

/**
 * Why a test that asked for a build failed.
 */
const reasonOf = <Value, Failure>(exit: Exit.Exit<Value, Failure>) => {
  return Exit.match(exit, {
    onFailure: Cause.pretty,
    onSuccess: Function.constant('it was built'),
  });
};

layer(NodeServices.layer)('the builds of a run', (it) => {
  it.effect('are one for each source, however many ask for it at once, and gone with the run', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const builder = yield* scriptedBuilder(Function.constant(BUILT));

      const folders = yield* Effect.gen(function* () {
        const { address } = yield* servedBuilds;

        const made = yield* Effect.all([buildFrom(address, 'tests/stand-in'), buildFrom(address, 'tests/whole'), buildFrom(address, 'tests/stand-in')], {
          concurrency: 'unbounded',
        });

        const later = yield* buildFrom(address, 'tests/stand-in');
        const isThere = yield* fileSystem.exists(later);

        assert.isTrue(isThere);

        return Array.append(made, later);
      }).pipe(builder.provided, Effect.scoped);

      const [standIn, whole, ...others] = folders;
      const lines = yield* builder.lines;
      const isLeft = yield* fileSystem.exists(standIn);

      assert.notStrictEqual(standIn, whole);
      assert.deepStrictEqual(others, [standIn, standIn]);
      assert.sameMembers(lines, [lineOf('tests/stand-in'), lineOf('tests/whole')]);
      assert.isFalse(isLeft);
    });
  });

  it.effect('are no other run’s, though both build the same source at once', () => {
    return Effect.gen(function* () {
      const builder = yield* scriptedBuilder(Function.constant(BUILT));

      const [one, other] = yield* Effect.gen(function* () {
        const first = yield* launcherBuilds;
        const second = yield* launcherBuilds;

        return yield* Effect.all([first.folderOf('tests/stand-in'), second.folderOf('tests/stand-in')], {
          concurrency: 'unbounded',
        });
      }).pipe(builder.provided);

      assert.notStrictEqual(one, other);
    });
  });

  it.effect('fail every test that asks for one that failed, each with what the build said, and are not tried again', () => {
    return Effect.gen(function* () {
      const builder = yield* scriptedBuilder(Function.constant(failing('main.ts holds a mistake')));

      const exits = yield* Effect.gen(function* () {
        const { address } = yield* servedBuilds;
        const asked = Effect.exit(buildFrom(address, 'tests/whole'));
        const first = yield* asked;
        const second = yield* asked;

        return [first, second];
      }).pipe(builder.provided);

      const lines = yield* builder.lines;

      yield* Effect.forEach(
        exits,
        (exit) => {
          return Effect.sync(() => {
            assert.include(reasonOf(exit), 'The Launcher of tests/whole was not built: its build ended with exit code 1\nmain.ts holds a mistake');
          });
        },
        {
          concurrency: 1,
          discard: true,
        },
      );
      assert.deepStrictEqual(lines, [lineOf('tests/whole')]);
    });
  });

  it.effect('cannot be changed by a test, however deep the file lies', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const started = yield* Ref.make<readonly StartedProcess[]>([]);
      const scripted = scriptedSpawner(started, Function.constant(BUILT));

      // Writes a file as the build does, into the folder it was given.
      const writing = ChildProcessSpawner.make(
        Effect.fnUntraced(function* (command) {
          const handle = yield* scripted.spawn(command);
          const [process] = yield* Ref.get(started);
          const named = Option.liftPredicate(process?.env.variables[BUILD_FOLDER], Predicate.isString);
          const folder = yield* Effect.orDie(Effect.fromOption(named));

          yield* fileSystem.makeDirectory(`${folder}/server`);
          yield* fileSystem.writeFileString(`${folder}/server/index.js`, 'built');

          return handle;
        }),
      );

      const { folderOf } = yield* Effect.provideService(launcherBuilds, ChildProcessSpawner.ChildProcessSpawner, writing);
      const build = yield* folderOf('tests/stand-in');
      const { mode } = yield* fileSystem.stat(`${build}/server/index.js`);

      // By its mode and not by a write, which nothing refuses where the tests run as root.
      assert.strictEqual(mode % 0o1000, 0o444);
    });
  });

  it.effect('say what went wrong where the building itself is broken', () => {
    return Effect.gen(function* () {
      const broken = ChildProcessSpawner.make(Function.constant(Effect.die('the builder is broken')));

      const exit = yield* Effect.gen(function* () {
        const { address } = yield* servedBuilds;

        return yield* Effect.exit(buildFrom(address, 'tests/whole'));
      }).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, broken));

      assert.include(reasonOf(exit), 'the builder is broken');
    });
  });

  it.effect('are one for a source though who asked first gave up at once', () => {
    return Effect.gen(function* () {
      const builder = yield* scriptedBuilder(Function.constant(BUILT));

      yield* Effect.gen(function* () {
        const { folderOf } = yield* launcherBuilds;

        const gaveUp = yield* Effect.forkChild(folderOf('tests/stand-in'), {
          startImmediately: true,
        });

        yield* Fiber.interrupt(gaveUp);
        yield* folderOf('tests/stand-in');
      }).pipe(builder.provided);

      const lines = yield* builder.lines;

      assert.deepStrictEqual(lines, [lineOf('tests/stand-in')]);
    });
  });

  it.effect('go on where the test that asked first gives up, and end with their reason where they hang', () => {
    return Effect.gen(function* () {
      const builder = yield* scriptedBuilder(Function.constant(HANGING));

      const exit = yield* Effect.gen(function* () {
        const { folderOf } = yield* launcherBuilds;
        const gaveUp = yield* forkUntilSleeping(folderOf('tests/stand-in'), BUILD_DEADLINE);

        yield* TestClock.adjust(Duration.seconds(100));
        yield* Fiber.interrupt(gaveUp);

        const waiting = yield* Effect.forkChild(folderOf('tests/stand-in'));

        yield* TestClock.adjust(Duration.seconds(10));

        return yield* Fiber.await(waiting);
      }).pipe(builder.provided);

      const lines = yield* builder.lines;

      assert.include(reasonOf(exit), 'The Launcher of tests/stand-in was not built: its build had not finished after 1m 50s');
      assert.deepStrictEqual(lines, [lineOf('tests/stand-in')]);
    });
  });

  it.effect('are made anew once they are forgotten, as a rerun of the watch mode does', () => {
    return Effect.gen(function* () {
      const answer = MutableRef.make(failing('a mistake'));

      const builder = yield* scriptedBuilder(() => {
        return MutableRef.get(answer);
      });

      const { after, before } = yield* Effect.gen(function* () {
        const { address, forget } = yield* servedBuilds;
        const asked = Effect.exit(buildFrom(address, 'tests/reported'));
        const mistaken = yield* asked;

        MutableRef.set(answer, BUILT);
        yield* forget;

        const mended = yield* asked;

        return {
          after: mended,
          before: mistaken,
        };
      }).pipe(builder.provided);

      assert.include(reasonOf(before), 'a mistake');
      assert.strictEqual(reasonOf(after), 'it was built');
    });
  });
});
