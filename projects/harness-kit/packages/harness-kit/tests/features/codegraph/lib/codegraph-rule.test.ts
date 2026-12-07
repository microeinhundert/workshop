import { assert, layer } from '@effect/vitest';
import { dyingFileSystem } from '@microeinhundert/test-kit/shared/lib/failing-file-system.ts';
import { forkUntilSleeping } from '@microeinhundert/test-kit/shared/lib/sleeping-fiber.ts';
import { writeFiles } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Duration, Effect, Fiber, FileSystem, Option, Path, String } from 'effect';
import { TestClock } from 'effect/testing';

import { CODEGRAPH_CONSTRUCTOR } from '#src/features/codegraph/lib/codegraph-constructor.ts';
import type { CodeGraphOptions } from '#src/features/codegraph/model/codegraph-context.ts';
import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import { bareRoot, fakeCodeGraphRoot, hangingCodeGraphRoot, LOCK_FILE, lockedCodeGraphRoot, RECORDED_UNLOCK, recordedArguments, signalledCodeGraphRoot } from '#tests/helpers/fake-codegraph.ts';
import { installScript, managerCheckout } from '#tests/helpers/package-manager-checkouts.ts';
import { sessionStartContext } from '#tests/helpers/session-start.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * Runs the Policy at a session start in the given folder, and returns the context it adds.
 */
const startIn = (cwd: string, options: CodeGraphOptions = {}) => {
  return sessionStartContext(CODEGRAPH_CONSTRUCTOR, cwd, options);
};

/**
 * A stand-in `codegraph` that syncs, in a repository root.
 */
const syncingRoot = fakeCodeGraphRoot({
  exitCode: 0,
  output: 'Synced 2 changed files',
});

layer(SESSION_STATE_LAYER)('CODEGRAPH_CONSTRUCTOR', (it) => {
  it.effect('is a built-in constructor named codegraph that fails open on session starts', () => {
    return Effect.gen(function* () {
      const found = Array.findFirst(BUILT_IN_CONSTRUCTORS, (constructor) => {
        return constructor.name === 'codegraph';
      });

      const rule = yield* Effect.fromResult(CODEGRAPH_CONSTRUCTOR.requireRule({}));

      assert.deepStrictEqual(
        Option.map(found, (constructor) => {
          return constructor.failMode;
        }),
        Option.some('open'),
      );
      assert.include(rule.events, 'SessionStart');
    });
  });

  it.effect('syncs the index of the repository root with its pinned codegraph', () => {
    return Effect.gen(function* () {
      const root = yield* syncingRoot;

      yield* startIn(root);

      const recorded = yield* recordedArguments(root);
      assert.strictEqual(recorded, `sync ${root}`);
    });
  });

  it.effect('syncs the checkout the payload’s cwd lies in, the worktree for an agent in one', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* syncingRoot;
      yield* writeFiles(root, {
        '.git': 'gitdir: /main/.git/worktrees/agent',
      });
      yield* fileSystem.makeDirectory(path.join(root, 'src', 'deep'), {
        recursive: true,
      });

      yield* startIn(path.join(root, 'src', 'deep'));

      const recorded = yield* recordedArguments(root);
      assert.strictEqual(recorded, `sync ${root}`);
    });
  });

  it.effect('tells the agent the index is synced and to ask CodeGraph first', () => {
    return Effect.gen(function* () {
      const root = yield* syncingRoot;

      const context = yield* startIn(root);

      assert.include(context, 'its index was synced at session start');
      assert.include(context, 'codegraph_explore');
      assert.include(context, `\`npx codegraph explore "<question>"\` run in ${root}`);
    });
  });

  it.effect('tells the agent to point codegraph_explore at the checkout, whose MCP server may serve another one', () => {
    return Effect.gen(function* () {
      const synced = yield* syncingRoot;

      const unsynced = yield* fakeCodeGraphRoot({
        exitCode: 1,
        output: 'CodeGraph not initialized',
      });

      const syncedContext = yield* startIn(synced);
      const unsyncedContext = yield* startIn(unsynced);

      assert.include(syncedContext, `pass \`projectPath: "${synced}"\` to codegraph_explore`);
      assert.include(unsyncedContext, `pass \`projectPath: "${unsynced}"\` to codegraph_explore`);
    });
  });

  it.effect('adds nothing for a synced index when the context is turned off', () => {
    return Effect.gen(function* () {
      const root = yield* syncingRoot;

      const context = yield* startIn(root, {
        context: false,
      });

      assert.strictEqual(context, '');
    });
  });

  it.effect('runs the codegraph the options name', () => {
    return Effect.gen(function* () {
      const root = yield* syncingRoot;
      const path = yield* Path.Path;
      const fileSystem = yield* FileSystem.FileSystem;
      yield* fileSystem.rename(path.join(root, 'node_modules', '.bin', 'codegraph'), path.join(root, 'node_modules', '.bin', 'cg'));

      const context = yield* startIn(root, {
        bin: 'node_modules/.bin/cg',
      });

      assert.include(context, 'its index was synced at session start');
    });
  });

  it.effect('tells the agent how to sync by hand, with the reason, when the sync fails', () => {
    return Effect.gen(function* () {
      const root = yield* fakeCodeGraphRoot({
        exitCode: 1,
        output: 'CodeGraph not initialized',
      });

      const context = yield* startIn(root);

      assert.include(context, 'codegraph sync exited with code 1: CodeGraph not initialized');
      assert.include(context, '`npx codegraph init --yes`');
      assert.include(context, 'codegraph_explore');
    });
  });

  it.effect('clears a lock whose process is gone with codegraph unlock and syncs', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* lockedCodeGraphRoot('2147483646|');

      const context = yield* startIn(root);

      const recorded = yield* recordedArguments(root);
      const unlocked = yield* fileSystem.readFileString(path.join(root, RECORDED_UNLOCK));
      const locked = yield* fileSystem.exists(path.join(root, LOCK_FILE));
      assert.include(context, 'its index was synced at session start');
      assert.strictEqual(recorded, `sync ${root}`);
      assert.strictEqual(String.trim(unlocked), `unlock ${root}`);
      assert.isFalse(locked);
    });
  });

  it.effect('tells the agent a lock whose process lives belongs to it, without advising codegraph unlock', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      // Process 1 always lives.
      const root = yield* lockedCodeGraphRoot('1|');

      const context = yield* startIn(root);

      const locked = yield* fileSystem.exists(path.join(root, LOCK_FILE));
      const unlocked = yield* fileSystem.exists(path.join(root, RECORDED_UNLOCK));
      assert.include(context, 'locked by a running process (PID 1, most likely the CodeGraph MCP server');
      assert.include(context, 'at the next session start');
      assert.notInclude(context, 'unlock');
      assert.notInclude(context, 'codegraph.lock');
      assert.isTrue(locked);
      assert.isFalse(unlocked);
    });
  });

  it.effect('counts a lock as cleared only when codegraph unlock exits with 0', () => {
    return Effect.gen(function* () {
      const root = yield* lockedCodeGraphRoot('2147483646|', 1);

      const context = yield* startIn(root);

      assert.include(context, 'could not sync its index');
      assert.include(context, 'CodeGraph database is locked by another process (PID 2147483646)');
      assert.notInclude(context, 'its index was synced at session start');
    });
  });

  it.effect('leaves a lock file that names no process id', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* lockedCodeGraphRoot('garbage');

      const context = yield* startIn(root);

      const unlocked = yield* fileSystem.exists(path.join(root, RECORDED_UNLOCK));
      assert.include(context, 'could not sync its index');
      assert.isFalse(unlocked);
    });
  });

  it.effect('reports a failed sync without the CodeGraph advice when the context is turned off', () => {
    return Effect.gen(function* () {
      const root = yield* fakeCodeGraphRoot({
        exitCode: 1,
        output: 'CodeGraph not initialized',
      });

      const context = yield* startIn(root, {
        context: false,
      });

      assert.include(context, 'codegraph sync exited with code 1');
      assert.notInclude(context, 'codegraph_explore');
    });
  });

  it.effect('stops a sync that outlasts the deadline and starts the session with the manual steps', () => {
    return Effect.gen(function* () {
      const root = yield* hangingCodeGraphRoot;

      const session = yield* forkUntilSleeping(
        startIn(root, {
          deadlineMillis: 300,
        }),
        Duration.millis(300),
      );

      yield* TestClock.adjust(Duration.millis(300));
      const context = yield* Fiber.join(session);

      assert.include(context, `CodeGraph could not sync its index of ${root} at session start (the check took longer than 300ms)`);
      assert.include(context, `Run \`codegraph sync\` in ${root}, or \`codegraph init --yes\` when it has no index with the project's program runner (\`npx\`, \`pnpm exec\` or \`bunx\`)`);
    });
  });

  it.effect('names the signal that stopped codegraph and keeps what it printed', () => {
    return Effect.gen(function* () {
      const root = yield* signalledCodeGraphRoot;

      const context = yield* startIn(root);

      assert.include(context, 'a command was stopped by SIGKILL before it finished: Indexing');
    });
  });

  it.effect('says the sync crashed, with the reason, when it dies', () => {
    return Effect.gen(function* () {
      const root = yield* syncingRoot;

      const context = yield* startIn(root).pipe(Effect.provideService(FileSystem.FileSystem, dyingFileSystem('exists', 'the disk vanished')));

      assert.include(context, `CodeGraph could not sync its index of ${root} at session start (the check crashed`);
      assert.include(context, 'the disk vanished');
      assert.include(context, '`codegraph init --yes`');
    });
  });

  it.effect('skips the sync with a one-line note pointing to the install command when codegraph is not installed', () => {
    return Effect.gen(function* () {
      const root = yield* bareRoot;

      const context = yield* startIn(root, {
        installCommand: 'pnpm install',
      });

      assert.strictEqual(context, `CodeGraph sync skipped: ${root} has no node_modules/.bin/codegraph. Run \`pnpm install\` in ${root}, then \`npx codegraph sync\`.`);
    });
  });

  it.effect('finds codegraph in pnpm’s hidden module folder and tells the agent to run it with pnpm exec', () => {
    return Effect.gen(function* () {
      const root = yield* managerCheckout('pnpm');
      yield* installScript(root, 'node_modules/.pnpm/node_modules/.bin/codegraph', "#!/bin/sh\necho 'Synced 0 changed files'\n");

      const context = yield* startIn(root);

      assert.include(context, `CodeGraph indexes ${root} and its index was synced at session start.`);
      assert.include(context, `\`pnpm exec codegraph explore "<question>"\` run in ${root}`);
    });
  });

  it.effect('names the install command and program runner of a bun checkout without codegraph', () => {
    return Effect.gen(function* () {
      const root = yield* managerCheckout('bun');

      const context = yield* startIn(root);

      assert.strictEqual(context, `CodeGraph sync skipped: ${root} has no node_modules/.bin/codegraph. Run \`bun install --frozen-lockfile\` in ${root}, then \`bunx codegraph sync\`.`);
    });
  });

  it.effect('says why it could not sync where the checkout’s package manager cannot be named', () => {
    return Effect.gen(function* () {
      const root = yield* managerCheckout('npm', {
        'pnpm-lock.yaml': "lockfileVersion: '9.0'\n",
      });

      const context = yield* startIn(root);

      assert.include(context, `CodeGraph could not sync its index of ${root} at session start (${root} holds the lockfiles of several package managers`);
    });
  });
});
