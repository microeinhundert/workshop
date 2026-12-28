import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { dyingFileSystem, forkUntilSleeping, hangingSpawner, mistypedAt, signalledSpawner, temporaryDirectory, unexpectedAt } from '@microeinhundert/test-kit';
import { Array, ByteSize, Duration, Effect, Fiber, FileSystem, Function, Option, pipe, Result, Schema, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import { WORKTREE_HEALTH_CONSTRUCTOR } from '#src/features/worktree/lib/worktree-health-constructor.ts';
import type { WrittenWorktreeHealthOptions } from '#src/features/worktree/model/worktree-health-options.ts';
import { installModules, repositoryWithWorktree } from '#tests/helpers/git-checkout.ts';
import { writeManagerCheckout } from '#tests/helpers/package-manager-checkouts.ts';
import { sessionStartContext } from '#tests/helpers/session-start.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A free-space limit no disk has less than, so the disk check passes.
 */
const NO_LIMIT: WrittenWorktreeHealthOptions = {
  lowDisk: '1 B',
};

/**
 * A free-space limit no disk reaches, so the disk check reports.
 */
const ALWAYS_LOW: WrittenWorktreeHealthOptions = {
  lowDisk: '1 EiB',
};

/**
 * Reads the free-space limit alone, as Effect reads a size with its unit: what it says of a text it refuses is what the
 * Policy passes on.
 */
const requireSizeOption = Schema.decodeUnknownResult(
  Schema.Struct({
    lowDisk: Schema.ByteSizeFromString,
  }),
);

/**
 * The first characters of a commit, as git abbreviates it.
 */
const short = (commit: string) => {
  return pipe(commit, String.slice(0, 8));
};

/**
 * Runs the Policy at a session start in the given folder, and returns the context it adds.
 */
const startIn = (cwd: string, options: WrittenWorktreeHealthOptions) => {
  return sessionStartContext(WORKTREE_HEALTH_CONSTRUCTOR, cwd, options);
};

layer(SESSION_STATE_LAYER)('WORKTREE_HEALTH_CONSTRUCTOR', (it) => {
  it.effect('is a built-in constructor named worktree-health that fails open on session starts and worktree tool calls', () => {
    return Effect.gen(function* () {
      const found = Array.findFirst(BUILT_IN_CONSTRUCTORS, (constructor) => {
        return constructor.name === 'worktree-health';
      });

      const rule = yield* Effect.fromResult(WORKTREE_HEALTH_CONSTRUCTOR.requireRule({}));

      assert.deepStrictEqual(
        Option.map(found, (constructor) => {
          return constructor.failMode;
        }),
        Option.some('open'),
      );
      assert.deepStrictEqual(rule.events, ['SessionStart', 'PreToolUse']);
    });
  });

  it.effect("tells the agent to fast-forward a worktree that starts behind the main checkout's HEAD", () => {
    return Effect.gen(function* () {
      const { first, main, second, worktree } = yield* repositoryWithWorktree(true);

      const context = yield* startIn(worktree, NO_LIMIT);

      assert.include(context, `This worktree (${worktree}) is at ${short(first)}`);
      assert.include(context, `the main checkout (${main}, ${short(second)})`);
      assert.include(context, `git -C ${worktree} merge --ff-only ${second}`);
      assert.include(context, 'is behind the main checkout');
      assert.include(context, 'meant to build on the session tip');
      assert.include(context, 'keep it and change nothing here');
    });
  });

  it.effect('says a worktree with commits of its own on an older base has diverged, and names no fast-forward as the fix', () => {
    return Effect.gen(function* () {
      const { worktree } = yield* repositoryWithWorktree(true);
      yield* git(worktree, ['commit', '--quiet', '--allow-empty', '-m', 'work']);

      const context = yield* startIn(worktree, NO_LIMIT);

      assert.include(context, 'has diverged from the main checkout');
      assert.notInclude(context, 'is behind the main checkout');
      assert.include(context, 'rebase its commits onto that commit');
    });
  });

  it.effect('checks the worktree the payload’s cwd lies in, from a folder inside it', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { worktree } = yield* repositoryWithWorktree(true);
      yield* fileSystem.makeDirectory(`${worktree}/src`);

      const context = yield* startIn(`${worktree}/src`, NO_LIMIT);

      assert.include(context, `This worktree (${worktree}) is at`);
    });
  });

  it.effect("adds nothing for a worktree at the main checkout's HEAD", () => {
    return Effect.gen(function* () {
      const { worktree } = yield* repositoryWithWorktree(false);

      const context = yield* startIn(worktree, NO_LIMIT);

      assert.strictEqual(context, '');
    });
  });

  it.effect('adds nothing for a worktree with commits on top of the main checkout HEAD', () => {
    return Effect.gen(function* () {
      const { worktree } = yield* repositoryWithWorktree(false);
      yield* git(worktree, ['commit', '--quiet', '--allow-empty', '-m', 'work']);

      const context = yield* startIn(worktree, NO_LIMIT);

      assert.strictEqual(context, '');
    });
  });

  it.effect('adds nothing for the main checkout itself', () => {
    return Effect.gen(function* () {
      const { main } = yield* repositoryWithWorktree(false);

      const context = yield* startIn(main, NO_LIMIT);

      assert.strictEqual(context, '');
    });
  });

  it.effect('adds nothing for a folder that is no git checkout', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      const context = yield* startIn(root, NO_LIMIT);

      assert.strictEqual(context, '');
    });
  });

  it.effect('reports the free space and the size of each worktree install when the disk is nearly full', () => {
    return Effect.gen(function* () {
      const { main, worktree } = yield* repositoryWithWorktree(false);
      yield* installModules(worktree, ByteSize.mebibytes(2));

      const context = yield* startIn(main, ALWAYS_LOW);

      assert.match(context, /^Only \d+(?:\.\d)? (?:B|KiB|MiB|GiB|TiB) are free on the disk of /u);
      assert.include(context, `free on the disk of ${main};`);
      assert.include(context, `${worktree}/node_modules (2 MiB)`);
      assert.include(context, 'rm -rf <worktree>/node_modules');
      assert.include(context, 'git worktree remove --force');
    });
  });

  it.effect('adds the store prune of pnpm and bun to the cleanup, since removing a hard-linked install alone frees little', () => {
    return Effect.gen(function* () {
      const pnpm = yield* repositoryWithWorktree(false);
      const bun = yield* repositoryWithWorktree(false);
      yield* writeManagerCheckout(pnpm.main, 'pnpm');
      yield* writeManagerCheckout(bun.main, 'bun');
      yield* installModules(pnpm.worktree, ByteSize.bytes(1));
      yield* installModules(bun.worktree, ByteSize.bytes(1));

      const inPnpm = yield* startIn(pnpm.main, ALWAYS_LOW);
      const inBun = yield* startIn(bun.main, ALWAYS_LOW);

      assert.include(inPnpm, 'then `pnpm store prune`: the sizes count the files the package manager hard-links from its store, which only that frees.');
      assert.include(inBun, 'then `bun pm cache rm`');
    });
  });

  it.effect('reports the install of a registered worktree that lies outside the worktrees folder', () => {
    return Effect.gen(function* () {
      const { main } = yield* repositoryWithWorktree(false);
      const elsewhere = `${yield* temporaryDirectory()}/other`;
      yield* git(main, ['worktree', 'add', '--quiet', '--detach', elsewhere, 'HEAD']);
      yield* installModules(elsewhere, ByteSize.mebibytes(2));

      const context = yield* startIn(main, ALWAYS_LOW);

      assert.include(context, `${elsewhere}/node_modules (`);
    });
  });

  it.effect('looks for unregistered worktrees in the configured worktrees folder', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();
      yield* installModules(`${root}/trees/left-behind`, ByteSize.bytes(1));

      const context = yield* startIn(root, {
        ...ALWAYS_LOW,
        worktreesFolder: 'trees',
      });

      assert.include(context, `${root}/trees/left-behind/node_modules`);
    });
  });

  it.effect('reports a nearly full disk when no worktree holds an install', () => {
    return Effect.gen(function* () {
      const { main } = yield* repositoryWithWorktree(false);

      const context = yield* startIn(main, ALWAYS_LOW);

      assert.include(context, 'No other worktree holds a node_modules.');
    });
  });

  it.effect('reports a nearly full disk of a folder that is no git checkout, with no worktrees', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      const context = yield* startIn(root, ALWAYS_LOW);

      assert.include(context, `free on the disk of ${root}`);
    });
  });

  it.effect('says the check crashed when it dies', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      const context = yield* startIn(root, ALWAYS_LOW).pipe(Effect.provideService(FileSystem.FileSystem, dyingFileSystem('readDirectory', 'the folder crashed')));

      assert.include(context, `Could not check the base commit, the free disk space and the install of ${root}`);
      assert.include(context, 'the check crashed');
      assert.include(context, 'the folder crashed');
    });
  });

  it.effect('stops a check whose command never exits at the deadline and says why', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      const session = yield* forkUntilSleeping(startIn(root, NO_LIMIT).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, hangingSpawner)), Duration.seconds(6));

      yield* TestClock.adjust(Duration.seconds(6));
      const context = yield* Fiber.join(session);

      assert.include(context, `Could not check the base commit, the free disk space and the install of ${root}`);
      assert.include(context, 'the check took longer than 6s');
    });
  });

  it.effect('stops at the configured deadline', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      const session = yield* forkUntilSleeping(
        startIn(root, {
          ...NO_LIMIT,
          deadlineMillis: 2000,
        }).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, hangingSpawner)),
        Duration.seconds(2),
      );

      yield* TestClock.adjust(Duration.seconds(2));
      const context = yield* Fiber.join(session);

      assert.include(context, 'the check took longer than 2s');
    });
  });

  it.effect('says which signal stopped a command of the check', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      const context = yield* startIn(root, NO_LIMIT).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, signalledSpawner));

      assert.include(context, `Could not check the base commit, the free disk space and the install of ${root}`);
      assert.include(context, 'a command was stopped by SIGKILL');
    });
  });

  it.effect('takes the low-disk limit as a size string in decimal or binary units', () => {
    return Effect.sync(() => {
      const rules = Array.map(['10 GiB', '1.5 GB', '512 mebibytes'], (lowDisk) => {
        return WORKTREE_HEALTH_CONSTRUCTOR.requireRule({
          lowDisk,
        });
      });

      assert.isTrue(Array.every(rules, Result.isSuccess));
    });
  });

  it.effect('refuses a low-disk limit of no bytes, a bare number, and an ambiguous unit', () => {
    return Effect.sync(() => {
      const written = [
        {
          lowDisk: '0 B',
        },
        {
          lowDisk: 10,
        },
        {
          lowDisk: '10 KB',
        },
      ];

      const refusals = Array.map(written, (options) => {
        return Result.match(WORKTREE_HEALTH_CONSTRUCTOR.requireRule(options), {
          onFailure: ({ message }) => {
            return message;
          },
          onSuccess: Function.constant('accepted'),
        });
      });

      // Effect's own refusal of the unit, at the option.
      const ambiguousUnit = Result.match(requireSizeOption(written[2]), {
        onFailure: ({ message }) => {
          return message;
        },
        onSuccess: Function.constant('a size'),
      });

      assert.deepStrictEqual(refusals, [unexpectedAt(['lowDisk'], 'a size of at least one byte'), mistypedAt(['lowDisk'], Schema.String.ast), ambiguousUnit]);
    });
  });
});
