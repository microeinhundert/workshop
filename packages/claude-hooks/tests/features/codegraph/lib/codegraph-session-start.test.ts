import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Duration, Effect, Fiber } from 'effect';
import { TestClock, TestConsole } from 'effect/testing';

import { startCodeGraphSession } from '#src/features/codegraph/lib/codegraph-session-start.ts';
import { bareRoot, fakeCodeGraphRoot, hangingCodeGraphRoot, recordedArguments, signalledCodeGraphRoot } from '#tests/helpers/fake-codegraph.ts';

/**
 * What the hook printed, where Claude Code reads the session context.
 */
const printed = Effect.map(TestConsole.logLines, (lines) => {
  return Array.join(Array.map(lines, globalThis.String), '\n');
});

layer(NodeServices.layer, {
  buildPerTest: true,
})('CodeGraph session start', (it) => {
  it.effect('syncs the index of the repository root with its pinned codegraph', () => {
    return Effect.gen(function* () {
      const root = yield* fakeCodeGraphRoot({
        exitCode: 0,
        output: 'Synced 2 changed files',
      });

      yield* startCodeGraphSession(root);

      const recorded = yield* recordedArguments(root);
      assert.strictEqual(recorded, `sync ${root}`);
    });
  });

  it.effect('tells the agent the index is synced and to ask CodeGraph first', () => {
    return Effect.gen(function* () {
      const root = yield* fakeCodeGraphRoot({
        exitCode: 0,
        output: 'Synced 2 changed files',
      });

      yield* startCodeGraphSession(root);

      const context = yield* printed;
      assert.include(context, `its index was synced at session start`);
      assert.include(context, 'codegraph_explore');
      assert.include(context, `\`npx codegraph explore "<question>"\` run in ${root}`);
    });
  });

  it.effect('tells the agent how to sync by hand, with the reason, when the sync fails', () => {
    return Effect.gen(function* () {
      const root = yield* fakeCodeGraphRoot({
        exitCode: 1,
        output: 'CodeGraph not initialized',
      });

      yield* startCodeGraphSession(root);

      const context = yield* printed;
      assert.include(context, 'codegraph sync exited with code 1: CodeGraph not initialized');
      assert.include(context, '`npx codegraph init --yes`');
      assert.include(context, 'codegraph_explore');
    });
  });

  it.effect('stops a sync that takes too long and starts the session with the manual steps', () => {
    return Effect.gen(function* () {
      const root = yield* hangingCodeGraphRoot;

      const session = yield* Effect.forkScoped(startCodeGraphSession(root));
      yield* TestClock.adjust(Duration.seconds(45));
      yield* Fiber.join(session);

      const context = yield* printed;
      assert.include(context, 'codegraph sync took longer than 45s');
    });
  });

  it.effect('names the signal that stopped codegraph and keeps what it printed', () => {
    return Effect.gen(function* () {
      const root = yield* signalledCodeGraphRoot;

      yield* startCodeGraphSession(root);

      const context = yield* printed;
      assert.include(context, 'codegraph sync was stopped by SIGKILL before it finished: Indexing');
    });
  });

  it.effect('skips the sync with a one-line note pointing to npm ci when codegraph is not installed', () => {
    return Effect.gen(function* () {
      const root = yield* bareRoot;

      yield* startCodeGraphSession(root);

      const lines = yield* TestConsole.logLines;
      assert.lengthOf(lines, 1);
      assert.include(globalThis.String(lines[0]), `CodeGraph sync skipped: ${root} has no node_modules/.bin/codegraph`);
      assert.include(globalThis.String(lines[0]), `Run \`npm ci\` in ${root}`);
    });
  });
});
