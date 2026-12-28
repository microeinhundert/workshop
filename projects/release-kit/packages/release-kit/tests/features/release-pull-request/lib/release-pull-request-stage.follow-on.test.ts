import { assert, layer } from '@effect/vitest';
import { Array, Effect, Exit, Function } from 'effect';

import { RELEASED_COMMIT, type World } from '#tests/helpers/fake-world.ts';
import { ASIDE_COMMIT, breakConfig, EARLIER_COMMIT, followingRepository, followingWorld, INVALID_CONFIG, noticesOf, openPullRequests, widgetsRelease } from '#tests/helpers/follow-on-scenario.ts';
import { mergeChangeset, releasePrRun } from '#tests/helpers/release-pr-scenario.ts';
import { approveOnNpm, cutOffAfter, factsOf, rejectOnNpm, summaryOf, uncut, workflowRun, writesOf } from '#tests/helpers/release-scenario.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';

/**
 * The changelog line of the follow-on release a followed `@acme/widgets` version starts.
 */
const followsLine = (version: string) => {
  return `- Follows [\`@acme/widgets\` ${version}](https://github.com/acme/widgets/releases/tag/widgets%40${version}).`;
};

/**
 * A changeset of gadgets' own, bumping `@acme/gadgets` as given.
 */
const gadgetsChangeset = (type: 'minor' | 'patch') => {
  return {
    id: 'glowing-gadgets',
    releases: [
      {
        name: '@acme/gadgets',
        type,
      },
    ],
    summary: 'Gadgets glow.',
  };
};

/**
 * A case of a hand-written changeset joining a follow-on: its bump, and the title and changelog entry expected.
 */
interface JoinedCase {
  readonly expected: string;
  readonly title: string;
  readonly type: 'minor' | 'patch';
}

/**
 * A sibling Project's broken configuration: what is wrong with it and the module text that makes it so.
 */
interface BrokenCase {
  readonly problem: string;
  readonly text: string;
}

layer(SCENARIO_SERVICES)('the release-pr stage: follow-on releases', (it) => {
  it.effect("adds a follow-on to the fed Project's release pull request once a followed release is approved and published, writing nothing to `.changeset/`", () => {
    return Effect.gen(function* () {
      const files = yield* followingRepository('1.3.0');
      const world = yield* followingWorld('1.3.0');

      yield* workflowRun(world, files.widgets, 'run-1');
      yield* approveOnNpm(world, '1.3.0');
      yield* workflowRun(world, files.widgets, 'run-2');
      const exit = yield* releasePrRun(world, files.gadgets, 'gadgets-1');

      assert.isTrue(Exit.isSuccess(exit));
      const facts = yield* factsOf(world);
      const opened = yield* openPullRequests(world);
      assert.deepStrictEqual(opened, [
        {
          body: `Merging this pull request releases gadgets with follow-on releases only: no hand-written changeset of gadgets is pending, so it ships nothing but the followed releases its changelog entries link. release-kit rewrites it from the default branch on every run while gadgets has pending changesets or followed releases.\n\n## @acme/gadgets 2.0.1\n\n### Patch Changes\n\n${followsLine('1.3.0')}`,
          title: 'chore(release): gadgets (follow-on only): @acme/gadgets 2.0.1',
        },
      ]);
      assert.deepStrictEqual(facts.changesets, []);
      assert.deepStrictEqual(facts.branches['changeset-release/gadgets']?.changesets, []);
      assert.strictEqual(facts.branches['changeset-release/gadgets']?.workspaces['@acme/gadgets']?.version, '2.0.1');
    });
  });

  it.effect('lists the followers in the summary of the run that publishes a followed release', () => {
    return Effect.gen(function* () {
      const files = yield* followingRepository('1.3.0');
      const world = yield* followingWorld('1.3.0');

      yield* workflowRun(world, files.widgets, 'run-1');
      const staging = yield* summaryOf(world, 'run-1');
      yield* approveOnNpm(world, '1.3.0');
      yield* workflowRun(world, files.widgets, 'run-2');
      const publishing = yield* summaryOf(world, 'run-2');

      assert.notInclude(staging, 'Followers to come');
      assert.include(publishing, '### Followers to come\n\n- `@acme/gadgets` of gadgets follows `@acme/widgets` 1.3.0: the next run of gadgets adds a follow-on release to its release pull request.\n');
    });
  });

  it.effect.each<BrokenCase>([
    {
      problem: 'declares no Project',
      text: INVALID_CONFIG,
    },
    {
      problem: 'does not parse',
      text: 'export default {\n',
    },
    {
      problem: 'throws on import',
      text: "throw new Error('gadgets cannot be configured');\n",
    },
  ])("finishes a release whose sibling Project's configuration $problem, and names that configuration in a notice", ({ text }) => {
    return Effect.gen(function* () {
      const files = yield* followingRepository('1.3.0');
      const world = yield* followingWorld('1.3.0');
      yield* breakConfig(files.gadgets, text);

      yield* workflowRun(world, files.widgets, 'run-1');
      yield* approveOnNpm(world, '1.3.0');
      const exit = yield* workflowRun(world, files.widgets, 'run-2');
      const summary = yield* summaryOf(world, 'run-2');
      const notices = yield* noticesOf(world, 'run-2');
      const facts = yield* factsOf(world);

      assert.isTrue(Exit.isSuccess(exit));
      assert.include(summary, '@acme/widgets 1.3.0: approved on npm');
      assert.notInclude(summary, 'Followers to come');
      assert.isTrue(
        Array.some(facts.releases, (release) => {
          return release.tag === 'widgets@1.3.0' && !release.draft;
        }),
      );
      assert.lengthOf(notices, 1);
      assert.include(notices[0], 'packages/gadgets/release.config.ts');
    });
  });

  it.effect('starts no follow-on from a followed release awaiting approval, nor from one rejected', () => {
    return Effect.gen(function* () {
      const files = yield* followingRepository('1.3.0');
      const world = yield* followingWorld('1.3.0');

      yield* workflowRun(world, files.widgets, 'run-1');
      yield* releasePrRun(world, files.gadgets, 'gadgets-1');
      const awaiting = yield* openPullRequests(world);
      yield* rejectOnNpm(world, '1.3.0');
      yield* workflowRun(world, files.widgets, 'run-2');
      yield* releasePrRun(world, files.gadgets, 'gadgets-2');
      const rejected = yield* openPullRequests(world);
      const summary = yield* summaryOf(world, 'gadgets-2');

      assert.deepStrictEqual([awaiting, rejected], [[], []]);
      assert.include(summary, 'No release pull request');
    });
  });

  it.effect.each<{
    readonly seed: (state: World) => World;
    readonly title: string;
  }>([
    {
      seed: widgetsRelease('widgets@1.4.0-next.0', RELEASED_COMMIT, {
        draft: false,
        prerelease: true,
      }),
      title: 'a published prerelease',
    },
    {
      seed: widgetsRelease('widgets@0.0.0-pr-12-20261208', RELEASED_COMMIT),
      title: 'a snapshot release',
    },
    {
      seed: widgetsRelease('widgets@1.3.0', EARLIER_COMMIT),
      title: "a release reachable from the follower's last release tag",
    },
    {
      seed: widgetsRelease('widgets@1.3.0', ASIDE_COMMIT),
      title: 'a release the checked-out commit does not reach',
    },
  ])('starts no follow-on from $title', ({ seed }) => {
    return Effect.gen(function* () {
      const files = yield* followingRepository('1.3.0');
      const world = yield* followingWorld('1.3.0', seed);

      const exit = yield* releasePrRun(world, files.gadgets, 'gadgets-1');
      const opened = yield* openPullRequests(world);

      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(opened, []);
    });
  });

  it.effect("starts no follow-on while the follower's own version is not yet tagged, its release still in flight", () => {
    return Effect.gen(function* () {
      const files = yield* followingRepository('1.3.0', '2.0.1');
      const world = yield* followingWorld('1.3.0', widgetsRelease('widgets@1.3.0', RELEASED_COMMIT));

      yield* releasePrRun(world, files.gadgets, 'gadgets-1');
      const opened = yield* openPullRequests(world);

      assert.deepStrictEqual(opened, []);
    });
  });

  it.effect('makes one follow-on of several followed releases', () => {
    return Effect.gen(function* () {
      const files = yield* followingRepository('1.3.1');
      const world = yield* followingWorld('1.3.1', Function.flow(widgetsRelease('widgets@1.3.0', RELEASED_COMMIT), widgetsRelease('widgets@1.3.1', RELEASED_COMMIT)));

      yield* releasePrRun(world, files.gadgets, 'gadgets-1');
      const opened = yield* openPullRequests(world);

      assert.deepStrictEqual(
        Array.map(opened, (pullRequest) => {
          return pullRequest.title;
        }),
        ['chore(release): gadgets (follow-on only): @acme/gadgets 2.0.1'],
      );
      assert.include(opened[0]?.body, `### Patch Changes\n\n${followsLine('1.3.0')}\n${followsLine('1.3.1')}`);
    });
  });

  it.effect.each<JoinedCase>([
    {
      expected: `### Minor Changes\n\n- Gadgets glow.\n\n### Patch Changes\n\n${followsLine('1.3.0')}`,
      title: 'chore(release): gadgets: @acme/gadgets 2.1.0',
      type: 'minor',
    },
    {
      expected: `### Patch Changes\n\n- Gadgets glow.\n${followsLine('1.3.0')}`,
      title: 'chore(release): gadgets: @acme/gadgets 2.0.1',
      type: 'patch',
    },
  ])('joins a hand-written $type changeset to the follow-on, its bump winning and its entry first', ({ expected, title, type }) => {
    return Effect.gen(function* () {
      const files = yield* followingRepository('1.3.0');
      const world = yield* followingWorld('1.3.0', widgetsRelease('widgets@1.3.0', RELEASED_COMMIT));
      yield* mergeChangeset(world, gadgetsChangeset(type));

      yield* releasePrRun(world, files.gadgets, 'gadgets-1');
      const opened = yield* openPullRequests(world);
      const facts = yield* factsOf(world);

      assert.strictEqual(opened[0]?.title, title);
      assert.include(opened[0]?.body, expected);
      assert.deepStrictEqual(facts.branches['changeset-release/gadgets']?.changesets, []);
    });
  });

  it.effect('ends where an uncut run ends when cut off after any write and run again', () => {
    return Effect.gen(function* () {
      const files = yield* followingRepository('1.3.0');
      const seed = widgetsRelease('widgets@1.3.0', RELEASED_COMMIT);
      const uninterrupted = yield* followingWorld('1.3.0', seed);
      yield* releasePrRun(uninterrupted, files.gadgets, 'gadgets-1');
      const expected = yield* factsOf(uninterrupted);
      const writes = yield* writesOf(uninterrupted);

      assert.strictEqual(writes, 3);

      yield* Effect.forEach(
        Array.range(1, writes),
        Effect.fnUntraced(function* (cut) {
          const world = yield* followingWorld('1.3.0', seed);
          yield* cutOffAfter(world, cut);
          const first = yield* releasePrRun(world, files.gadgets, 'gadgets-1');
          yield* uncut(world);
          yield* releasePrRun(world, files.gadgets, 'gadgets-2');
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
