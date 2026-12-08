import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Exit, Ref, Struct } from 'effect';
import { Command } from 'effect/cli';
import { TestConsole } from 'effect/testing';

import { releaseKitCommand } from '#src/app/cli/release-kit-command.ts';
import type { Deployment } from '#src/shared/model/github-records.ts';
import type { Environment } from '#src/shared/model/github-settings.ts';
import type { FakeWorld, World, WorldSettings } from '#tests/helpers/fake-world.ts';
import { releasedWorld } from '#tests/helpers/lane-scenario.ts';
import { factsOf, onMaintainersMachine, WIDGETS_CONFIG, writesOf } from '#tests/helpers/release-scenario.ts';

/**
 * release-kit's command tree, run on the given arguments.
 */
const releaseKit = Command.runWith(releaseKitCommand, {
  version: '0.0.0',
});

/**
 * `setup --config <file>` through the command tree, on an admin's machine against the world.
 */
const setup = (world: FakeWorld, configFile: string) => {
  return releaseKit(['setup', '--config', configFile]).pipe(onMaintainersMachine(world));
};

/**
 * A Deployment of a pull request's lane instance whose newest status is the given one.
 */
const instanceDeployment = (environment: string, id: number, state: 'inactive' | 'success'): Deployment => {
  return {
    environment,
    id,
    payload: {
      handle: '@acme/widgets@0.0.0-pr-1',
      run: 'run-pr',
      target: '@acme/widgets',
      version: '0.0.0-pr-1',
    },
    ref: 'feature',
    statuses: [
      {
        description: '',
        state,
      },
    ],
  };
};

/**
 * An environment accepting any ref with no reviewers, as a Deployment creates it.
 */
const bareEnvironment = (name: string): Environment => {
  return {
    name,
    refMode: 'any',
    refs: [],
    reviewers: [],
  };
};

/**
 * Changes the world's settings and Deployments, as an admin or earlier runs left them.
 */
const seed = (world: FakeWorld, change: (state: World) => World) => {
  return Ref.update(world.state, change);
};

/**
 * The world's settings now.
 */
const settingsOf = Effect.fnUntraced(function* (world: FakeWorld) {
  const facts = yield* factsOf(world);

  return facts.settings;
});

/**
 * Pull requests' lane instances: `widgets/pr-3` torn down, `widgets/pr-4` still deployed and another Project's
 * `gadgets/pr-5` torn down.
 */
const withLaneInstances = (state: World): World => {
  return {
    ...state,
    deployments: Array.appendAll(state.deployments, [instanceDeployment('widgets/pr-3', 901, 'inactive'), instanceDeployment('widgets/pr-4', 902, 'success'), instanceDeployment('gadgets/pr-5', 903, 'inactive')]),
    settings: Struct.assign(state.settings, {
      environments: Array.appendAll(state.settings.environments, [bareEnvironment('widgets/pr-3'), bareEnvironment('widgets/pr-4'), bareEnvironment('gadgets/pr-5')]),
    }),
  };
};

/**
 * {@link WIDGETS_CONFIG} with a Pages site that `prod` carries too, so its approval is the environment's reviewers on a
 * public repository.
 */
const WITH_SITE = {
  ...WIDGETS_CONFIG,
  targets: [
    ...WIDGETS_CONFIG.targets,
    {
      kind: 'pages',
      outputDirectory: 'dist',
      workspace: '@acme/site',
    },
  ],
};

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('release-kit setup', (it) => {
  it.effect('makes each lane’s environment, turns on immutable releases, deletes stale lane instances and names missing secrets without writing them', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* releasedWorld(['1.2.0']);
      yield* seed(world, withLaneInstances);
      const before = yield* factsOf(world);

      const exit = yield* setup(world, configFile);
      const lines = yield* TestConsole.logLines;
      const after = yield* factsOf(world);

      const expected: WorldSettings = {
        ...before.settings,
        environments: [
          {
            name: 'widgets/prod',
            refMode: 'custom',
            refs: [
              {
                id: 4,
                name: 'main',
                type: 'branch',
              },
              {
                id: 5,
                name: 'widgets@*',
                type: 'tag',
              },
            ],
            reviewers: [],
          },
          bareEnvironment('widgets/pr-4'),
          bareEnvironment('gadgets/pr-5'),
        ],
        immutableReleases: true,
      };

      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(after.settings, expected);
      assert.deepStrictEqual(
        Array.map(after.deployments, (deployment) => {
          return deployment.environment;
        }),
        ['widgets/prod', 'widgets/pr-4', 'gadgets/pr-5'],
      );
      assert.deepStrictEqual(lines, [
        'Set up the environment `widgets/prod`: it accepts branch main, tag widgets@*, with no required reviewers.',
        'Turned on immutable releases.',
        'Deleted the lane-instance environment `widgets/pr-3`, which had no active Deployment.',
        'The repository has no secret `NPM_TOKEN`: add it as a repository or organization secret (release-kit never writes secrets).',
      ]);
    });
  });

  it.effect('changes nothing on a second run', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* releasedWorld(['1.2.0']);
      yield* seed(world, withLaneInstances);
      yield* setup(world, configFile);
      const before = yield* factsOf(world);
      const writes = yield* writesOf(world);
      const printed = yield* TestConsole.logLines;

      const exit = yield* setup(world, configFile);
      const after = yield* factsOf(world);
      const writesAfter = yield* writesOf(world);
      const printedAfter = yield* TestConsole.logLines;
      const lines = Array.drop(printedAfter, printed.length);

      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(after, before);
      assert.strictEqual(writesAfter, writes);
      assert.deepStrictEqual(lines, ['The repository has no secret `NPM_TOKEN`: add it as a repository or organization secret (release-kit never writes secrets).']);
    });
  });

  it.effect('on a public repository, gives a lane its environment’s reviewers approve the admin, keeping reviewers it has', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* releasedWorld(['1.2.0'], WITH_SITE);

      yield* seed(world, (state) => {
        return {
          ...state,
          settings: {
            ...state.settings,
            secrets: ['NPM_TOKEN'],
            visibility: 'public',
          },
        };
      });

      yield* setup(world, configFile);
      const first = yield* settingsOf(world);

      yield* seed(world, (state) => {
        return {
          ...state,
          settings: {
            ...state.settings,
            environments: Array.map(state.settings.environments, (environment) => {
              return {
                ...environment,
                reviewers: [
                  {
                    id: 7,
                    type: 'Team',
                  },
                ],
              };
            }),
          },
        };
      });

      yield* setup(world, configFile);
      const second = yield* settingsOf(world);

      assert.deepStrictEqual(
        Array.map(first.environments, (environment) => {
          return environment.reviewers;
        }),
        [
          [
            {
              id: 41,
              type: 'User',
            },
          ],
        ],
      );
      assert.deepStrictEqual(
        Array.map(second.environments, (environment) => {
          return environment.reviewers;
        }),
        [
          [
            {
              id: 7,
              type: 'Team',
            },
          ],
        ],
      );
    });
  });
});
