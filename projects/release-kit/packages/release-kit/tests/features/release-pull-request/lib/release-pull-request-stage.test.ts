import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Exit } from 'effect';

import { RELEASED_COMMIT } from '#tests/helpers/fake-world.ts';
import { mergeChangeset, pendingWorld, releasePrRun, widgetsChangeset } from '#tests/helpers/release-pr-scenario.ts';
import { cutOffAfter, factsOf, summaryOf, uncut, widgetsRepository, writesOf } from '#tests/helpers/release-scenario.ts';

/**
 * A minor changeset of `@acme/widgets`.
 */
const FLAT = widgetsChangeset('flat-widgets', 'minor', 'Widgets fold flat.');

/**
 * A major changeset of `@acme/widgets`.
 */
const ROUND = widgetsChangeset('round-widgets', 'major', 'Widgets come round.');

layer(NodeServices.layer)('the release-pr stage', (it) => {
  it.effect('opens the release pull request on changeset-release/<name>, the default branch left as it was', () => {
    return Effect.gen(function* () {
      const world = yield* pendingWorld([FLAT]);
      const configFile = yield* widgetsRepository('1.2.0');

      const exit = yield* releasePrRun(world, configFile, 'run-1');

      assert.isTrue(Exit.isSuccess(exit));
      const facts = yield* factsOf(world);
      assert.deepStrictEqual(facts.pullRequests, [
        {
          base: 'main',
          body: facts.pullRequests[0]?.body ?? '',
          head: 'changeset-release/widgets',
          number: 1,
          title: 'chore(release): widgets: @acme/widgets 1.3.0',
        },
      ]);
      assert.include(facts.pullRequests[0]?.body, 'Widgets fold flat.');
      assert.deepStrictEqual(facts.branches['changeset-release/widgets'], {
        changesets: [],
        message: 'chore(release): widgets: @acme/widgets 1.3.0',
        parent: RELEASED_COMMIT,
        workspaces: {
          '@acme/widgets': {
            folder: 'packages/widgets',
            version: '1.3.0',
          },
        },
      });
      assert.deepStrictEqual(facts.changesets, [FLAT]);
      const summary = yield* summaryOf(world, 'run-1');
      assert.include(summary, 'Release pull request #1');
    });
  });

  it.effect('updates the open release pull request after another changeset merges, opening no second one', () => {
    return Effect.gen(function* () {
      const world = yield* pendingWorld([FLAT]);
      const configFile = yield* widgetsRepository('1.2.0');

      yield* releasePrRun(world, configFile, 'run-1');
      yield* mergeChangeset(world, ROUND);
      const exit = yield* releasePrRun(world, configFile, 'run-2');

      assert.isTrue(Exit.isSuccess(exit));
      const facts = yield* factsOf(world);
      assert.lengthOf(facts.pullRequests, 1);
      assert.strictEqual(facts.pullRequests[0]?.number, 1);
      assert.strictEqual(facts.pullRequests[0]?.title, 'chore(release): widgets: @acme/widgets 2.0.0');
      assert.include(facts.pullRequests[0]?.body, 'Widgets come round.');
      assert.strictEqual(facts.branches['changeset-release/widgets']?.workspaces['@acme/widgets']?.version, '2.0.0');
    });
  });

  it.effect('writes nothing where no pending changeset names a package, and says so', () => {
    return Effect.gen(function* () {
      const world = yield* pendingWorld([]);
      const configFile = yield* widgetsRepository('1.2.0');

      const exit = yield* releasePrRun(world, configFile, 'run-1');

      const writes = yield* writesOf(world);
      const summary = yield* summaryOf(world, 'run-1');

      assert.isTrue(Exit.isSuccess(exit));
      assert.strictEqual(writes, 0);
      assert.include(summary, 'No release pull request');
    });
  });

  it.effect('ends where an uncut run ends when cut off after any write and run again', () => {
    return Effect.gen(function* () {
      const uninterrupted = yield* pendingWorld([FLAT]);
      const configFile = yield* widgetsRepository('1.2.0');
      yield* releasePrRun(uninterrupted, configFile, 'run-1');
      const expected = yield* factsOf(uninterrupted);
      const writes = yield* writesOf(uninterrupted);

      assert.strictEqual(writes, 3);

      yield* Effect.forEach(
        Array.range(1, writes),
        Effect.fnUntraced(function* (cut) {
          const world = yield* pendingWorld([FLAT]);
          yield* cutOffAfter(world, cut);
          const first = yield* releasePrRun(world, configFile, 'run-1');
          yield* uncut(world);
          yield* releasePrRun(world, configFile, 'run-2');
          const facts = yield* factsOf(world);

          assert.isTrue(Exit.hasInterrupts(first));
          assert.deepStrictEqual(facts, expected);
        }),
        {
          concurrency: 1,
        },
      );
    });
  });
});
