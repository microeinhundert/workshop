import { assert, layer } from '@effect/vitest';
import { Array, Effect, Exit, Option, Struct } from 'effect';

import type { Environment } from '#src/shared/model/github-settings.ts';
import type { World } from '#tests/helpers/fake-world.ts';
import { releasedWorld } from '#tests/helpers/lane-scenario.ts';
import { WIDGETS_CONFIG } from '#tests/helpers/release-scenario.ts';
import { seed, settingsOf, setup } from '#tests/helpers/setup-scenario.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';

/**
 * {@link WIDGETS_CONFIG} with a `hotfix` lane fed by manual runs, whose environment accepts any ref.
 */
const WITH_HOTFIX = {
  ...WIDGETS_CONFIG,
  lanes: {
    ...WIDGETS_CONFIG.lanes,
    hotfix: {
      approval: false,
      source: 'dispatch',
    },
  },
  targets: [
    {
      kind: 'npm',
      lanes: ['hotfix', 'prod'],
      tag: 'widgets@{version}',
      workspace: '@acme/widgets',
    },
  ],
};

/**
 * The world with the given environments, as an admin left them.
 */
const withEnvironments = (environments: readonly Environment[]) => {
  return (state: World): World => {
    return {
      ...state,
      settings: Struct.assign(state.settings, {
        environments,
      }),
    };
  };
};

/**
 * The environment of a name among the world's settings.
 */
const named = (environments: readonly Environment[], name: string) => {
  return Array.findFirst(environments, (environment) => {
    return environment.name === name;
  });
};

// A test console per case, so each reads only what its own run printed.
layer(SCENARIO_SERVICES, {
  buildPerTest: true,
})('release-kit setup: an environment changing what it accepts', (it) => {
  it.effect('lets an environment that accepted only custom refs accept any ref, its policies gone with the change', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* releasedWorld(['1.2.0'], WITH_HOTFIX);

      yield* seed(
        world,
        withEnvironments([
          {
            name: 'widgets/hotfix',
            preventSelfReview: false,
            refMode: 'custom',
            refs: [
              {
                id: 2,
                name: 'main',
                type: 'branch',
              },
            ],
            reviewers: [],
            waitTimer: 0,
          },
        ]),
      );

      const exit = yield* setup(world, configFile);
      const settings = yield* settingsOf(world);

      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(named(settings.environments, 'widgets/hotfix').pipe(Option.getOrThrow), {
        name: 'widgets/hotfix',
        preventSelfReview: false,
        refMode: 'any',
        refs: [],
        reviewers: [],
        waitTimer: 0,
      });
    });
  });

  it.effect('keeps the reviewers an environment has on a private repository, where its lane’s approval is not theirs', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* releasedWorld(['1.2.0']);

      yield* seed(
        world,
        withEnvironments([
          {
            name: 'widgets/prod',
            preventSelfReview: false,
            refMode: 'any',
            refs: [],
            reviewers: [
              {
                id: 7,
                type: 'Team',
              },
            ],
            waitTimer: 0,
          },
        ]),
      );

      const exit = yield* setup(world, configFile);
      const settings = yield* settingsOf(world);

      assert.isTrue(Exit.isSuccess(exit));
      const prod = named(settings.environments, 'widgets/prod').pipe(Option.getOrThrow);

      assert.strictEqual(prod.refMode, 'custom');
      assert.deepStrictEqual(prod.reviewers, [
        {
          id: 7,
          type: 'Team',
        },
      ]);
    });
  });

  it.effect('keeps the wait timer and self-review rule of an environment whose protection it changes', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* releasedWorld(['1.2.0']);

      yield* seed(
        world,
        withEnvironments([
          {
            name: 'widgets/prod',
            preventSelfReview: true,
            refMode: 'any',
            refs: [],
            reviewers: [],
            waitTimer: 30,
          },
        ]),
      );

      const exit = yield* setup(world, configFile);
      const settings = yield* settingsOf(world);
      const prod = named(settings.environments, 'widgets/prod').pipe(Option.getOrThrow);

      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual([prod.refMode, prod.waitTimer, prod.preventSelfReview], ['custom', 30, true]);
    });
  });

  it.effect('makes an environment that accepted the protected branches accept only custom refs, over the policies GitHub kept hidden', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* releasedWorld(['1.2.0']);

      yield* seed(
        world,
        withEnvironments([
          {
            name: 'widgets/prod',
            preventSelfReview: false,
            refMode: 'protected',
            refs: [
              {
                id: 2,
                name: 'main',
                type: 'branch',
              },
              {
                id: 3,
                name: 'old@*',
                type: 'tag',
              },
            ],
            reviewers: [],
            waitTimer: 0,
          },
        ]),
      );

      const exit = yield* setup(world, configFile);
      const settings = yield* settingsOf(world);

      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(named(settings.environments, 'widgets/prod').pipe(Option.getOrThrow), {
        name: 'widgets/prod',
        preventSelfReview: false,
        refMode: 'custom',
        refs: [
          {
            id: 2,
            name: 'main',
            type: 'branch',
          },
          {
            id: 4,
            name: 'widgets@*',
            type: 'tag',
          },
        ],
        reviewers: [],
        waitTimer: 0,
      });
    });
  });
});
