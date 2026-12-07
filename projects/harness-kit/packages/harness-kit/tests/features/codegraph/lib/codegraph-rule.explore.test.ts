import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, FileSystem, Option, Path } from 'effect';
import { TestClock } from 'effect/testing';

import { CODEGRAPH_CONSTRUCTOR } from '#src/features/codegraph/lib/codegraph-constructor.ts';
import { explore, indexedWorktree, mainCheckout } from '#tests/helpers/codegraph-explore.ts';
import { awaitEndedBuildLog, awaitRecordedBuilds, fakeCodeGraphRoot, LOCK_FILE, lockedCodeGraphRoot, RECORDED_ARGUMENTS, recordedArguments, releaseBuild, unindexedCheckout } from '#tests/helpers/fake-codegraph.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

layer(SESSION_STATE_LAYER)('CODEGRAPH_CONSTRUCTOR on a call of codegraph_explore', (it) => {
  it.effect('runs on the codegraph_explore MCP tool as well as at a session start', () => {
    return Effect.gen(function* () {
      const rule = yield* Effect.fromResult(CODEGRAPH_CONSTRUCTOR.requireRule({}));

      assert.deepStrictEqual(rule.events, ['PreToolUse', 'SessionStart']);
      assert.deepStrictEqual(rule.tools, ['mcp__codegraph__codegraph_explore']);
    });
  });

  it.effect('lets a call from the checkout the session started in through, without a sync, since its server watches it', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* indexedWorktree();

      const answer = yield* explore(root, root, Option.none());
      const synced = yield* fileSystem.exists(path.join(root, RECORDED_ARGUMENTS));

      assert.strictEqual(answer, 'Allow');
      assert.isFalse(synced);
    });
  });

  it.effect('refuses a call from a worktree without projectPath, naming the worktree to pass', () => {
    return Effect.gen(function* () {
      const main = yield* mainCheckout;
      const worktree = yield* indexedWorktree();

      const answer = yield* explore(main, worktree, Option.none());

      assert.strictEqual(
        answer,
        `Deny: codegraph_explore answers from the index of ${main}, the checkout its MCP server was started in, not of ${worktree}, the checkout this agent works in.\nFix: Call codegraph_explore again with \`projectPath: "${worktree}"\`.`,
      );
    });
  });

  it.effect('refuses a call from a worktree whose projectPath names another checkout', () => {
    return Effect.gen(function* () {
      const main = yield* mainCheckout;
      const worktree = yield* indexedWorktree();

      const answer = yield* explore(main, worktree, Option.some(main));

      assert.include(answer, `Deny: codegraph_explore answers from the index of ${main}`);
    });
  });

  it.effect('syncs the worktree’s own index, which no MCP server watches, and lets a call with its projectPath through', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const main = yield* mainCheckout;
      const worktree = yield* indexedWorktree();

      const answer = yield* explore(main, worktree, Option.some(path.join(worktree, 'src')));
      const recorded = yield* recordedArguments(worktree);

      assert.strictEqual(answer, 'Allow');
      assert.strictEqual(recorded, `sync ${worktree}`);
    });
  });

  it.effect('lets the call through, with how to sync by hand, when the sync fails, as one another call’s sync of the same index turns away', () => {
    return Effect.gen(function* () {
      const main = yield* mainCheckout;

      const worktree = yield* fakeCodeGraphRoot({
        exitCode: 1,
        output: 'database is locked',
      });

      const answer = yield* explore(main, worktree, Option.some(worktree));

      assert.include(answer, `Context: CodeGraph could not sync its index of ${worktree} (codegraph sync exited with code 1: database is locked).`);
    });
  });

  it.effect('clears the lock of a dead process in the worktree and syncs before letting the call through', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const main = yield* mainCheckout;
      const worktree = yield* lockedCodeGraphRoot('2147483646|');

      const answer = yield* explore(main, worktree, Option.some(worktree));

      const recorded = yield* recordedArguments(worktree);
      const locked = yield* fileSystem.exists(path.join(worktree, LOCK_FILE));
      assert.strictEqual(answer, 'Allow');
      assert.strictEqual(recorded, `sync ${worktree}`);
      assert.isFalse(locked);
    });
  });

  it.effect('names the live holder of the worktree’s lock, without advising codegraph unlock', () => {
    return Effect.gen(function* () {
      const main = yield* mainCheckout;
      // Process 1 always lives.
      const worktree = yield* lockedCodeGraphRoot('1|');

      const answer = yield* explore(main, worktree, Option.some(worktree));

      assert.include(answer, 'locked by a running process (PID 1, most likely the CodeGraph MCP server');
      assert.notInclude(answer, 'unlock');
    });
  });

  it.effect('advises codegraph unlock when the lock of a gone process remains after the one unlock', () => {
    return Effect.gen(function* () {
      const main = yield* mainCheckout;
      const worktree = yield* lockedCodeGraphRoot('2147483646|', 0, Option.some('2147483645|'));

      const answer = yield* explore(main, worktree, Option.some(worktree));

      assert.include(answer, 'lock of a process that is gone remains');
      assert.include(answer, `codegraph unlock ${worktree}`);
    });
  });

  it.effect('refuses a call from a worktree without an index and starts building one there in the background', () => {
    return Effect.gen(function* () {
      const main = yield* mainCheckout;
      const worktree = yield* unindexedCheckout(0);

      const answer = yield* explore(main, worktree, Option.some(worktree));
      // Live clock: the build runs in a real process, which records itself on real time, never on the test clock.
      const builds = yield* TestClock.withLive(awaitRecordedBuilds(worktree, 1));

      assert.include(answer, `Deny: CodeGraph has no index of ${worktree} yet, so harness-kit started`);
      assert.include(answer, `Fix: Search the code without CodeGraph until the build ends, then call codegraph_explore again with \`projectPath: "${worktree}"\`.`);
      assert.deepStrictEqual(builds, [`init --yes ${worktree}`]);
    });
  });

  it.effect('refuses a call from a worktree whose index build failed, with how to build it by hand', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const main = yield* mainCheckout;
      const worktree = yield* unindexedCheckout(1);

      yield* explore(main, worktree, Option.some(worktree));
      yield* releaseBuild(worktree);
      // Live clock: the build runs in a real process, which ends on real time, never on the test clock.
      yield* TestClock.withLive(awaitEndedBuildLog(worktree));
      yield* fileSystem.remove(path.join(worktree, '.codegraph'), {
        recursive: true,
      });
      const answer = yield* explore(main, worktree, Option.some(worktree));

      assert.include(answer, 'exited with code 1 and left no index');
      assert.include(answer, `Fix: Build the index by hand with \`npx codegraph init --yes\` in ${worktree}, then call codegraph_explore again with \`projectPath: "${worktree}"\`.`);
    });
  });

  it.effect('refuses a call from a worktree without codegraph, naming the install', () => {
    return Effect.gen(function* () {
      const main = yield* mainCheckout;

      const worktree = yield* temporaryDirectory({
        '.git/HEAD': 'ref: refs/heads/agent\n',
      });

      const answer = yield* explore(main, worktree, Option.some(worktree));

      assert.include(answer, `Deny: ${worktree} has no node_modules/.bin/codegraph to build its own CodeGraph index with`);
      assert.include(answer, `Fix: Run \`npm ci\` in ${worktree}, then \`npx codegraph init --yes\` there.`);
    });
  });
});
