import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { dyingFileSystem } from '@studio/test-kit/shared/lib/failing-file-system.ts';
import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Array, Duration, Effect, Fiber, FileSystem, pipe, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestClock, TestConsole } from 'effect/testing';

import { startWorktreeSession } from '#src/features/worktree/lib/worktree-session-start.ts';
import { git, installModules, repositoryWithWorktree } from '#tests/helpers/git-checkout.ts';
import { hangingSpawner, signalledSpawner } from '#tests/helpers/scripted-spawner.ts';

/**
 * What the hook printed, where Claude Code reads the session context.
 */
const printed = Effect.map(TestConsole.logLines, (lines) => {
  return Array.join(Array.map(lines, globalThis.String), '\n');
});

/**
 * The first characters of a commit, as git abbreviates it.
 */
const short = (commit: string) => {
  return pipe(commit, String.slice(0, 8));
};

/**
 * A free-space limit no disk has less than, so the disk check passes.
 */
const NO_LIMIT = 0;

/**
 * A free-space limit no disk reaches, so the disk check reports.
 */
const ALWAYS_LOW = Number.MAX_SAFE_INTEGER;

layer(NodeServices.layer, {
  buildPerTest: true,
})('Worktree session start', (it) => {
  it.effect("tells the agent to fast-forward a worktree that starts behind the main checkout's HEAD", () => {
    return Effect.gen(function* () {
      const { first, main, second, worktree } = yield* repositoryWithWorktree(true);

      yield* startWorktreeSession(worktree, NO_LIMIT);

      const context = yield* printed;
      assert.include(context, `This worktree (${worktree}) is at ${short(first)}`);
      assert.include(context, `the main checkout (${main}, ${short(second)})`);
      assert.include(context, `git -C ${worktree} merge --ff-only ${second}`);
    });
  });

  it.effect("prints nothing for a worktree at the main checkout's HEAD", () => {
    return Effect.gen(function* () {
      const { worktree } = yield* repositoryWithWorktree(false);

      yield* startWorktreeSession(worktree, NO_LIMIT);

      const context = yield* printed;
      assert.strictEqual(context, '');
    });
  });

  it.effect('prints nothing for a worktree with commits on top of the main checkout HEAD', () => {
    return Effect.gen(function* () {
      const { worktree } = yield* repositoryWithWorktree(false);

      yield* git(worktree, ['commit', '--quiet', '--allow-empty', '-m', 'work']);
      yield* startWorktreeSession(worktree, NO_LIMIT);

      const context = yield* printed;
      assert.strictEqual(context, '');
    });
  });

  it.effect('prints nothing for the main checkout itself', () => {
    return Effect.gen(function* () {
      const { main } = yield* repositoryWithWorktree(false);

      yield* startWorktreeSession(main, NO_LIMIT);

      const context = yield* printed;
      assert.strictEqual(context, '');
    });
  });

  it.effect('prints nothing for a folder that is no git checkout', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      yield* startWorktreeSession(root, NO_LIMIT);

      const context = yield* printed;
      assert.strictEqual(context, '');
    });
  });

  it.effect('reports the free space and the size of each worktree install when the disk is nearly full', () => {
    return Effect.gen(function* () {
      const { main, worktree } = yield* repositoryWithWorktree(false);

      yield* installModules(worktree, 2 * 1024 * 1024);
      yield* startWorktreeSession(main, ALWAYS_LOW);

      const context = yield* printed;
      assert.include(context, `free on the disk of ${main}`);
      assert.include(context, `${worktree}/node_modules (`);
      assert.include(context, 'git worktree remove --force');
    });
  });

  it.effect('reports the install of a registered worktree that lies outside .claude/worktrees', () => {
    return Effect.gen(function* () {
      const { main } = yield* repositoryWithWorktree(false);
      const elsewhere = `${yield* temporaryDirectory()}/other`;

      yield* git(main, ['worktree', 'add', '--quiet', '--detach', elsewhere, 'HEAD']);
      yield* installModules(elsewhere, 2 * 1024 * 1024);
      yield* startWorktreeSession(main, ALWAYS_LOW);

      const context = yield* printed;
      assert.include(context, `${elsewhere}/node_modules (`);
    });
  });

  it.effect('reports a nearly full disk when no worktree holds an install', () => {
    return Effect.gen(function* () {
      const { main } = yield* repositoryWithWorktree(false);

      yield* startWorktreeSession(main, ALWAYS_LOW);

      const context = yield* printed;
      assert.include(context, 'No other worktree holds a node_modules.');
    });
  });

  it.effect('reports a nearly full disk of a folder that is no git checkout, with no worktrees', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      yield* startWorktreeSession(root, ALWAYS_LOW);

      const context = yield* printed;
      assert.include(context, `free on the disk of ${root}`);
    });
  });

  it.effect('says the check crashed when it dies', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      yield* startWorktreeSession(root, ALWAYS_LOW).pipe(Effect.provideService(FileSystem.FileSystem, dyingFileSystem('readDirectory', 'the folder crashed')));

      const context = yield* printed;
      assert.include(context, `Could not check the base commit and the free disk space of ${root}`);
      assert.include(context, 'the check crashed: the folder crashed');
    });
  });

  it.effect('stops a check whose command never exits at the deadline and prints why', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      const session = yield* startWorktreeSession(root, NO_LIMIT, Duration.seconds(6)).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, hangingSpawner), Effect.forkScoped);

      yield* TestClock.adjust(Duration.seconds(5));
      const early = yield* printed;
      assert.strictEqual(early, '');

      yield* TestClock.adjust(Duration.seconds(1));
      yield* Fiber.join(session);

      const context = yield* printed;
      assert.include(context, `Could not check the base commit and the free disk space of ${root}`);
      assert.include(context, 'the session-start checks took longer than 6s in all');
    });
  });

  it.effect('says which signal stopped a command of the check', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      yield* startWorktreeSession(root, NO_LIMIT).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, signalledSpawner));

      const context = yield* printed;
      assert.include(context, `Could not check the base commit and the free disk space of ${root}`);
      assert.include(context, 'a command was stopped by SIGKILL');
    });
  });
});
