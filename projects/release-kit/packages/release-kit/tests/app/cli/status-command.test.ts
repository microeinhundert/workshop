import { assert, layer } from '@effect/vitest';
import { Array, ConfigProvider, Effect, Exit } from 'effect';
import { Command } from 'effect/cli';
import { TestConsole } from 'effect/testing';

import { releaseKitCommand } from '#src/app/cli/release-kit-command.ts';
import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { GitHubRefused, GitHubRequestFailed } from '#src/shared/model/github-failures.ts';
import { makeWorld } from '#tests/helpers/fake-world.ts';
import { moveByHand, releasedWorld } from '#tests/helpers/lane-scenario.ts';
import { checkoutVersion, factsOf, onMaintainersMachine, workflowRun, writesOf } from '#tests/helpers/release-scenario.ts';
import { seed } from '#tests/helpers/setup-scenario.ts';
import { SITE_CONFIG, siteRepository } from '#tests/helpers/site-scenario.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';
import { withWorldPlatforms } from '#tests/helpers/world-services.ts';

/**
 * release-kit's command tree, run on the given arguments.
 */
const releaseKit = Command.runWith(releaseKitCommand, {
  version: '0.0.0',
});

/**
 * A world where `@acme/widgets` 1.2.0 and 1.3.0 were released into `prod`, 1.4.0 was staged and awaits approval, and a
 * person moved `latest` back to 1.2.0 by hand; and its configuration file.
 */
const awaitingWorld = Effect.fnUntraced(function* () {
  const { configFile, world } = yield* releasedWorld(['1.2.0', '1.3.0']);

  yield* checkoutVersion(world, configFile, {
    commit: 'c0ffee0000000000000000000000000000000140',
    version: '1.4.0',
  });
  yield* workflowRun(world, configFile, 'release-1.4.0');
  yield* moveByHand(world, 'latest', '1.2.0');

  return {
    configFile,
    world,
  };
});

/**
 * What `status` prints of {@link awaitingWorld} before its settings warnings.
 */
const LANES = [
  '## Status of widgets',
  '',
  '### `@acme/widgets`',
  '',
  '- `prod` (dist-tag `latest`): intended 1.3.0, current 1.2.0, awaiting approval 1.4.0',
  '',
  '### Approval',
  '',
  '- `prod` of `@acme/widgets`: npm two-factor approval of the staged publish (`release-kit approve`)',
  '',
  '### Settings',
  '',
];

/**
 * {@link SITE_CONFIG} with its `prod` lane approved, which on a public repository is its environment's reviewers.
 */
const APPROVED_SITE: ReleaseConfigInput = {
  ...SITE_CONFIG,
  lanes: {
    prod: {
      approval: true,
      source: 'release',
    },
  },
};

/**
 * What `status` says before the settings it could not check.
 */
const UNCHECKED = 'release-kit could not check these settings, so it reports nothing about them:';

/**
 * A read the network proxy of a cloud session refuses, as it answers a path of the given API it does not let through.
 */
const refusedByProxy = (api: string) => {
  return Effect.fail(
    GitHubRequestFailed.make({
      fix: 'Use a GitHub token with `Administration: read` access to the repository.',
      message: `GitHub answered 403: Access to this ${api} path is not permitted through this proxy.`,
      reason: GitHubRefused.make({
        status: 403,
      }),
    }),
  );
};

// A test console per case, so each reads only what its own run printed.
layer(SCENARIO_SERVICES, {
  buildPerTest: true,
})('release-kit status', (it) => {
  it.effect('lists each lane’s intended, current and awaiting releases, its approval and the settings that drifted from what setup makes, writing nothing', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* awaitingWorld();
      const before = yield* factsOf(world);
      const writes = yield* writesOf(world);

      const exit = yield* releaseKit(['status', '--config', configFile]).pipe(onMaintainersMachine(world));
      const lines = yield* TestConsole.logLines;
      const after = yield* factsOf(world);
      const writesAfter = yield* writesOf(world);

      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(after, before);
      assert.strictEqual(writesAfter, writes);
      assert.deepStrictEqual(lines, [
        Array.join(
          [
            ...LANES,
            '- GitHub settings drifted from what `release-kit setup` makes: the environment `widgets/prod` accepts any ref, not only branch main, tag widgets@*.',
            '- GitHub settings drifted from what `release-kit setup` makes: immutable releases are off.',
            '- GitHub settings drifted from what `release-kit setup` makes: the repository has no secret `NPM_TOKEN`.',
            '',
          ],
          '\n',
        ),
      ]);
    });
  });

  it.effect('takes the repository from the GitHub connection where `GITHUB_REPOSITORY` is not set, as on a maintainer’s machine', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* awaitingWorld();

      const exit = yield* releaseKit(['status', '--config', configFile]).pipe(
        Effect.provideService(
          ConfigProvider.ConfigProvider,
          ConfigProvider.fromEnv({
            env: {},
          }),
        ),
        onMaintainersMachine(world),
      );

      const lines = yield* TestConsole.logLines;

      assert.isTrue(Exit.isSuccess(exit));
      assert.include(Array.join(Array.map(lines, String), '\n'), '- `prod` (dist-tag `latest`): intended 1.3.0, current 1.2.0, awaiting approval 1.4.0');
    });
  });

  it.effect('says which settings it could not read with the token it has, and fails nothing', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* awaitingWorld();

      const refused = Effect.fail(
        GitHubRequestFailed.make({
          fix: 'Grant the token the permission.',
          message: 'GitHub answered 403: Resource not accessible by personal access token.',
          reason: GitHubRefused.make({
            status: 403,
          }),
        }),
      );

      const exit = yield* releaseKit(['status', '--config', configFile]).pipe(
        withWorldPlatforms(world, {
          github: {
            immutableReleases: refused,
            secretNames: refused,
          },
        }),
        onMaintainersMachine(world),
      );

      const lines = yield* TestConsole.logLines;

      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(lines, [
        Array.join(
          [
            ...LANES,
            '- GitHub settings drifted from what `release-kit setup` makes: the environment `widgets/prod` accepts any ref, not only branch main, tag widgets@*.',
            '',
            UNCHECKED,
            '',
            '- immutable releases, since release-kit could not read whether they are on: GitHub answered 403: Resource not accessible by personal access token.',
            "- the secret `NPM_TOKEN`, since release-kit could not read the repository's secrets: GitHub answered 403: Resource not accessible by personal access token.",
            '',
          ],
          '\n',
        ),
      ]);
    });
  });

  it.effect('names the environments and secrets it could not check where the network refuses their reads, reporting no drift of them and the rest it read', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* awaitingWorld();

      const exit = yield* releaseKit(['status', '--config', configFile]).pipe(
        withWorldPlatforms(world, {
          github: {
            environments: refusedByProxy('GitHub API'),
            secretNames: refusedByProxy('GitHub Actions'),
          },
        }),
        onMaintainersMachine(world),
      );

      const lines = yield* TestConsole.logLines;

      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(lines, [
        Array.join(
          [
            ...LANES,
            '- GitHub settings drifted from what `release-kit setup` makes: immutable releases are off.',
            '',
            UNCHECKED,
            '',
            "- the environment `widgets/prod` and stale pull request lane instances, since release-kit could not read the repository's environments: GitHub answered 403: Access to this GitHub API path is not permitted through this proxy.",
            "- the secret `NPM_TOKEN`, since release-kit could not read the repository's secrets: GitHub answered 403: Access to this GitHub Actions path is not permitted through this proxy.",
            '',
          ],
          '\n',
        ),
      ]);
    });
  });

  it.effect('still says how a lane is approved on a public repository where the environments cannot be read', () => {
    return Effect.gen(function* () {
      const configFile = yield* siteRepository('1.3.0', APPROVED_SITE);
      const world = yield* makeWorld();

      yield* seed(world, (state) => {
        return {
          ...state,
          settings: {
            ...state.settings,
            immutableReleases: true,
            visibility: 'public',
          },
        };
      });

      const exit = yield* releaseKit(['status', '--config', configFile]).pipe(
        withWorldPlatforms(world, {
          github: {
            environments: refusedByProxy('GitHub API'),
          },
        }),
        onMaintainersMachine(world),
      );

      const lines = yield* TestConsole.logLines;
      const printed = Array.join(Array.map(lines, String), '\n');

      assert.isTrue(Exit.isSuccess(exit));
      assert.include(printed, "- `prod` of `@acme/site`: the environment's required reviewers");
      assert.include(
        printed,
        Array.join(
          [
            '### Settings',
            '',
            'What release-kit could check of the GitHub settings is what `release-kit setup` makes.',
            '',
            UNCHECKED,
            '',
            "- the environment `site/prod` and stale pull request lane instances, since release-kit could not read the repository's environments: GitHub answered 403: Access to this GitHub API path is not permitted through this proxy.",
          ],
          '\n',
        ),
      );
    });
  });
});
