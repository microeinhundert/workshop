import { assert, layer } from '@effect/vitest';
import { forkUntilSleeping } from '@studio/test-kit/shared/lib/sleeping-fiber.ts';
import { temporaryDirectory, writeFiles } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Duration, Effect, Fiber, FileSystem, Match, Option, Path, Record } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { CODEGRAPH_CONSTRUCTOR } from '#src/features/codegraph/lib/codegraph-constructor.ts';
import { CODEGRAPH_EXPLORE_TOOL, type CodeGraphOptions } from '#src/features/codegraph/model/codegraph-context.ts';
import { HookInputSchema, SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import type { Decision } from '#src/features/hook/model/decision.ts';
import { awaitEndedBuildLog, awaitRecordedBuilds, fakeCodeGraphRoot, hangingCodeGraphRoot, RECORDED_ARGUMENTS, recordedArguments, releaseBuild, signalledCodeGraphRoot, unindexedCheckout } from '#tests/helpers/fake-codegraph.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';
import { hangingSpawner } from '#tests/helpers/scripted-spawner.ts';
import { SESSION_STATE_LAYER, withEnvironment } from '#tests/helpers/session-state.ts';

/**
 * A call of the codegraph_explore MCP tool by an agent working in `cwd`, with the given `projectPath`, if any.
 */
const exploreCall = (cwd: string, projectPath: Option.Option<string>) => {
  return HookInputSchema.cases.PreToolUse.make({
    agentId: Option.none(),
    agentType: Option.none(),
    cwd,
    sessionId: SessionIdSchema.make('session-1'),
    toolInput: {
      command: Option.none(),
      filePath: Option.none(),
      notebookPath: Option.none(),
      raw: Record.getSomes({
        projectPath,
        query: Option.some('codeGraphRule'),
      }),
    },
    toolName: CODEGRAPH_EXPLORE_TOOL,
    toolResponse: Option.none(),
    transcriptPath: '/work/transcript.jsonl',
  });
};

/**
 * A Decision as text: its tag, then what it tells the agent.
 */
const answerOf = (decision: Decision) => {
  return Match.value(decision).pipe(
    Match.tag('Deny', (deny) => {
      return `Deny: ${deny.reason}\nFix: ${deny.fix}`;
    }),
    Match.tag('Context', (context) => {
      return `Context: ${context.text}`;
    }),
    Match.orElse((other) => {
      return other._tag;
    }),
  );
};

/**
 * The checkout the session started in, whose index the CodeGraph MCP server serves.
 */
const mainCheckout = temporaryDirectory({
  '.git/HEAD': 'ref: refs/heads/main\n',
});

/**
 * Runs the Policy with the given options on a call of codegraph_explore from an agent in `cwd`, in a session started
 * in `project`, and returns its answer ({@link answerOf}).
 */
const exploreWith = (options: CodeGraphOptions) => {
  return Effect.fnUntraced(function* (project: string, cwd: string, projectPath: Option.Option<string>) {
    const rule = yield* Effect.fromResult(CODEGRAPH_CONSTRUCTOR.requireRule(options));

    const decision = yield* rule.run(exploreCall(cwd, projectPath)).pipe(
      placedAt(project),
      withEnvironment({
        CLAUDE_PROJECT_DIR: project,
      }),
    );

    return answerOf(decision);
  });
};

/**
 * Runs the Policy with its default options on a call of codegraph_explore ({@link exploreWith}).
 */
const explore = exploreWith({});

/**
 * Runs the Policy with a deadline of 300 milliseconds on a call of codegraph_explore ({@link exploreWith}).
 */
const exploreBriefly = exploreWith({
  deadlineMillis: 300,
});

/**
 * A git checkout, as a worktree of the main checkout, with a CodeGraph index whose stand-in `codegraph` syncs.
 */
const indexedWorktree = Effect.fnUntraced(function* () {
  const root = yield* fakeCodeGraphRoot({
    exitCode: 0,
    output: 'Synced',
  });

  yield* writeFiles(root, {
    '.git/HEAD': 'ref: refs/heads/agent\n',
  });

  return root;
});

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

  it.effect('lets the call through, with how to sync by hand, when the sync fails', () => {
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

  it.effect('lets the call through, with how to sync by hand, when the sync outlasts the deadline', () => {
    return Effect.gen(function* () {
      const main = yield* mainCheckout;
      const worktree = yield* hangingCodeGraphRoot;

      const call = yield* forkUntilSleeping(exploreBriefly(main, worktree, Option.some(worktree)), Duration.millis(300));

      yield* TestClock.adjust(Duration.millis(300));
      const answer = yield* Fiber.join(call);

      assert.include(answer, `Context: CodeGraph could not sync its index of ${worktree} (the check took longer than 300ms).`);
    });
  });

  it.effect('lets the call through, with how to sync by hand, when a signal ends the sync', () => {
    return Effect.gen(function* () {
      const main = yield* mainCheckout;
      const worktree = yield* signalledCodeGraphRoot;

      const answer = yield* explore(main, worktree, Option.some(worktree));

      assert.include(answer, `Context: CodeGraph could not sync its index of ${worktree} (a command was stopped by SIGKILL before it finished: Indexing).`);
    });
  });

  it.effect('refuses the call, rather than let it read another checkout’s index, when the check of a worktree without an index outlasts the deadline', () => {
    return Effect.gen(function* () {
      const main = yield* mainCheckout;
      const worktree = yield* unindexedCheckout(0);

      const call = yield* forkUntilSleeping(exploreBriefly(main, worktree, Option.some(worktree)).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, hangingSpawner)), Duration.millis(300));

      yield* TestClock.adjust(Duration.millis(300));
      const answer = yield* Fiber.join(call);

      assert.include(answer, `Deny: CodeGraph could not check its index of ${worktree} (the check took longer than 300ms), and it has none`);
      assert.include(answer, `Fix: Run \`codegraph init --yes\` in ${worktree}`);
    });
  });

  it.effect('skips the sync while another call’s sync of the same worktree holds the lock', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const main = yield* mainCheckout;
      const worktree = yield* indexedWorktree();
      yield* writeFiles(worktree, {
        '.git/harness-kit/codegraph-sync.lock': '',
      });

      const answer = yield* explore(main, worktree, Option.some(worktree));
      const synced = yield* fileSystem.exists(path.join(worktree, RECORDED_ARGUMENTS));

      assert.strictEqual(answer, 'Allow');
      assert.isFalse(synced);
    });
  });

  it.effect('takes over the lock of a sync that stopped long ago, syncs, and leaves no lock behind', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const main = yield* mainCheckout;
      const worktree = yield* indexedWorktree();
      const lock = path.join(worktree, '.git', 'harness-kit', 'codegraph-sync.lock');
      yield* writeFiles(worktree, {
        '.git/harness-kit/codegraph-sync.lock': '',
      });
      yield* fileSystem.utimes(lock, 0, 0);
      yield* TestClock.adjust(Duration.minutes(1));

      const answer = yield* explore(main, worktree, Option.some(worktree));
      const recorded = yield* recordedArguments(worktree);
      const locked = yield* fileSystem.exists(lock);

      assert.strictEqual(answer, 'Allow');
      assert.strictEqual(recorded, `sync ${worktree}`);
      assert.isFalse(locked);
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
