import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Exit, Ref, Struct } from 'effect';

import type { FakeWorld } from '#tests/helpers/fake-world.ts';
import { pendingWorld, releasePrRun, widgetsChangeset } from '#tests/helpers/release-pr-scenario.ts';
import { cutOffAfter, factsOf, summaryOf, uncut, widgetsRepository, writesOf } from '#tests/helpers/release-scenario.ts';

/**
 * A minor changeset of `@acme/widgets`.
 */
const FLAT = widgetsChangeset('flat-widgets', 'minor', 'Widgets fold flat.');

/**
 * A world whose release pull request a first run opened, after which its changesets left `.changeset/` without it, as
 * a cleanup merged into the default branch would.
 */
const staleWorld = Effect.fnUntraced(function* (configFile: string) {
  const world = yield* pendingWorld([FLAT]);
  yield* releasePrRun(world, configFile, 'run-1');

  yield* Ref.update(world.state, (state) => {
    return Struct.assign(state, {
      changesets: [],
    });
  });

  return world;
});

/**
 * The writes a world has seen so far.
 */
const writesSince = Effect.fnUntraced(function* (world: FakeWorld, before: number) {
  const writes = yield* writesOf(world);

  return writes - before;
});

layer(NodeServices.layer)('the release-pr stage once nothing is pending', (it) => {
  it.effect('closes the release pull request left open, saying why in its body and in the summary', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.2.0');
      const world = yield* staleWorld(configFile);

      const exit = yield* releasePrRun(world, configFile, 'run-2');
      const facts = yield* factsOf(world);
      const summary = yield* summaryOf(world, 'run-2');

      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(facts.pullRequests, []);
      assert.lengthOf(facts.closedPullRequests, 1);
      assert.match(facts.closedPullRequests[0]?.body ?? '', /^Closed by release-kit: no pending changeset names a package of the Project\./u);
      assert.include(facts.closedPullRequests[0]?.body, 'Widgets fold flat.');
      assert.include(summary, 'Closed release pull request #1 on `changeset-release/widgets`: no pending changeset names a package of the Project.');
    });
  });

  it.effect('ends where an uncut run ends when cut off after closing it and run again', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.2.0');
      const uninterrupted = yield* staleWorld(configFile);
      const before = yield* writesOf(uninterrupted);
      yield* releasePrRun(uninterrupted, configFile, 'run-2');
      const expected = yield* factsOf(uninterrupted);
      const writes = yield* writesSince(uninterrupted, before);

      const world = yield* staleWorld(configFile);
      yield* cutOffAfter(world, 1);
      const first = yield* releasePrRun(world, configFile, 'run-2');
      yield* uncut(world);
      yield* releasePrRun(world, configFile, 'run-3');
      const facts = yield* factsOf(world);

      assert.strictEqual(writes, 1);
      assert.isTrue(Exit.hasInterrupts(first));
      assert.deepStrictEqual(facts, expected);
    });
  });
});
