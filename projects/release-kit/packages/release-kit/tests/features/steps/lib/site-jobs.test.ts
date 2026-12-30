import { assert, layer } from '@effect/vitest';
import { Array, Cause, Effect, Exit, Option, Record, Ref, Struct } from 'effect';

import { makeWorld, RELEASED_COMMIT, type World } from '#tests/helpers/fake-world.ts';
import { attachedAsset } from '#tests/helpers/release-assets.ts';
import { cutOffAfter, factsOf, summaryOf, uncut, workflowRun, writesOf } from '#tests/helpers/release-scenario.ts';
import { builtPage, checkoutSite, deploySite, SITE_CONFIG, SITE_DRY_RUN, siteRepository } from '#tests/helpers/site-scenario.ts';
import { SCENARIO_SERVICES, workflowRunOn } from '#tests/helpers/workflow-jobs.ts';

/**
 * The commit a second release of the site is made from.
 */
const NEXT_COMMIT = 'c0ffee0000000000000000000000000000000002';

/**
 * The page GitHub Pages serves now, none before a deployment.
 */
const servedPage = (state: World) => {
  return Option.flatMap(state.pages, Record.get('index.html'));
};

/**
 * The versions of the `site/prod` Deployments whose newest status is `success`, newest first.
 */
const succeededVersions = (state: World) => {
  const succeeded = Array.filter(state.deployments, (deployment) => {
    return (
      deployment.environment === 'site/prod' &&
      Option.exists(Array.head(deployment.statuses), (status) => {
        return status.state === 'success';
      })
    );
  });

  return Array.map(succeeded, (deployment) => {
    return deployment.payload.version;
  });
};

layer(SCENARIO_SERVICES)('A Pages target released by the reusable workflow', (it) => {
  it.effect('builds the site, attaches it to a published GitHub Release and deploys it to Pages from that asset', () => {
    return Effect.gen(function* () {
      const configFile = yield* siteRepository('1.3.0');
      const world = yield* makeWorld();

      const exit = yield* workflowRun(world, configFile, 'run-1');

      assert.isTrue(Exit.isSuccess(exit));
      const state = yield* Ref.get(world.state);
      assert.deepStrictEqual(state.tags, {
        'site@1.3.0': RELEASED_COMMIT,
      });
      assert.deepStrictEqual(
        Array.map(state.releases, (release) => {
          return [release.tag, release.draft, release.assets];
        }),
        [['site@1.3.0', false, [attachedAsset(1, 'acme-site-1.3.0-site.tar.gz')]]],
      );
      assert.deepStrictEqual(servedPage(state), Option.some(builtPage('1.3.0', RELEASED_COMMIT)));
      assert.deepStrictEqual(succeededVersions(state), ['1.3.0']);
      assert.deepStrictEqual(
        Array.map(state.deployments, (deployment) => {
          return deployment.payload.handle;
        }),
        ['site@1.3.0/acme-site-1.3.0-site.tar.gz'],
      );
    });
  });

  it.effect('says in the run summary which site it released, with its GitHub Release and asset', () => {
    return Effect.gen(function* () {
      const configFile = yield* siteRepository('1.3.0');
      const world = yield* makeWorld();

      yield* workflowRun(world, configFile, 'run-1');

      const summary = yield* summaryOf(world, 'run-1');
      assert.include(summary, '- @acme/site 1.3.0: released into prod; its GitHub Release on site@1.3.0 carries acme-site-1.3.0-site.tar.gz.');
      assert.notInclude(summary, 'Nothing to release.');
    });
  });

  it.effect('marks the Deployment failed where GitHub Pages does not deploy the site, so that a rerun deploys it again', () => {
    return Effect.gen(function* () {
      const configFile = yield* siteRepository('1.3.0');

      const world = yield* makeWorld((empty) => {
        return {
          ...empty,
          pagesRefuses: true,
        };
      });

      const refused = yield* workflowRun(world, configFile, 'run-1');
      const failed = yield* Ref.get(world.state);

      yield* Ref.update(world.state, (state) => {
        return Struct.assign(state, {
          pagesRefuses: false,
        });
      });

      const exit = yield* workflowRun(world, configFile, 'run-1');

      assert.deepStrictEqual(Option.map(Exit.findErrorOption(refused), Struct.get('_tag')), Option.some('SiteCommandFailed'));
      assert.deepStrictEqual(
        Array.map(failed.deployments, (deployment) => {
          return Array.map(deployment.statuses, Struct.get('state'));
        }),
        [['failure', 'in_progress']],
      );
      assert.isTrue(Exit.isSuccess(exit));
      const state = yield* Ref.get(world.state);
      assert.deepStrictEqual(servedPage(state), Option.some(builtPage('1.3.0', RELEASED_COMMIT)));
      assert.deepStrictEqual(succeededVersions(state), ['1.3.0']);
    });
  });

  it.effect('changes nothing on a rerun of a finished release', () => {
    return Effect.gen(function* () {
      const configFile = yield* siteRepository('1.3.0');
      const world = yield* makeWorld();

      yield* workflowRun(world, configFile, 'run-1');
      const before = yield* factsOf(world);
      const exit = yield* workflowRun(world, configFile, 'run-2');

      assert.isTrue(Exit.isSuccess(exit));
      const facts = yield* factsOf(world);
      assert.deepStrictEqual(facts, before);
    });
  });

  it.effect('rolls back to an earlier release by deploying its asset again, never a rebuild', () => {
    return Effect.gen(function* () {
      const configFile = yield* siteRepository('1.3.0');
      const world = yield* makeWorld();

      yield* workflowRun(world, configFile, 'run-1');
      yield* checkoutSite(world, configFile, {
        commit: NEXT_COMMIT,
        version: '1.4.0',
      });
      yield* workflowRun(world, configFile, 'run-2');
      const released = yield* Ref.get(world.state);
      const exit = yield* workflowRunOn(deploySite('1.3.0'))(world, configFile, 'run-3');

      assert.isTrue(Exit.isSuccess(exit));
      const state = yield* Ref.get(world.state);
      assert.deepStrictEqual(servedPage(released), Option.some(builtPage('1.4.0', NEXT_COMMIT)));
      assert.deepStrictEqual(servedPage(state), Option.some(builtPage('1.3.0', RELEASED_COMMIT)));
      assert.deepStrictEqual(Array.head(succeededVersions(state)), Option.some('1.3.0'));
      assert.deepStrictEqual(state.releases, released.releases);
    });
  });

  it.effect('never deploys a rerun of a cut-off run over the newer version the lane serves since', () => {
    return Effect.gen(function* () {
      const configFile = yield* siteRepository('1.3.0');
      const world = yield* makeWorld();

      yield* cutOffAfter(world, 4);
      yield* workflowRun(world, configFile, 'run-1');
      yield* uncut(world);

      yield* checkoutSite(world, configFile, {
        commit: NEXT_COMMIT,
        version: '1.4.0',
      });

      yield* workflowRun(world, configFile, 'run-2');

      yield* checkoutSite(world, configFile, {
        commit: RELEASED_COMMIT,
        version: '1.3.0',
      });

      const exit = yield* workflowRun(world, configFile, 'run-1');

      assert.isTrue(Exit.isSuccess(exit));
      const state = yield* Ref.get(world.state);
      assert.deepStrictEqual(servedPage(state), Option.some(builtPage('1.4.0', NEXT_COMMIT)));
      assert.deepStrictEqual(succeededVersions(state), ['1.4.0']);
    });
  });

  it.effect('refuses to roll back to a version whose GitHub Release has no site build, writing nothing', () => {
    return Effect.gen(function* () {
      const configFile = yield* siteRepository('1.3.0');

      const world = yield* makeWorld((empty) => {
        return {
          ...empty,
          releases: [
            {
              assets: [],
              body: 'Released by hand.',
              draft: false,
              id: 41,
              name: 'site@1.2.0',
              prerelease: false,
              tag: 'site@1.2.0',
            },
          ],
          tags: {
            'site@1.2.0': 'c0ffee0000000000000000000000000000000000',
          },
        };
      });

      const before = yield* factsOf(world);
      const exit = yield* workflowRunOn(deploySite('1.2.0'))(world, configFile, 'run-1');

      const failure = Exit.findErrorOption(exit);
      assert.deepStrictEqual(
        Option.map(failure, (error) => {
          return error._tag;
        }),
        Option.some('SiteAssetMissing'),
      );
      assert.include(Cause.pretty(Exit.isFailure(exit) ? exit.cause : Cause.empty), 'has no site build');
      const facts = yield* factsOf(world);
      assert.deepStrictEqual(facts, before);
    });
  });

  it.effect('records a site awaiting its sign-off as a pending Deployment in the deploy job, deploying nothing to Pages', () => {
    return Effect.gen(function* () {
      const configFile = yield* siteRepository('1.3.0', {
        ...SITE_CONFIG,
        lanes: {
          prod: {
            approval: true,
            source: 'release',
          },
        },
      });

      const world = yield* makeWorld();

      const exit = yield* workflowRun(world, configFile, 'run-1');

      assert.isTrue(Exit.isSuccess(exit));
      const state = yield* Ref.get(world.state);
      assert.deepStrictEqual(servedPage(state), Option.none());
      assert.deepStrictEqual(
        Array.map(state.deployments, (deployment) => {
          return [deployment.environment, deployment.payload.version, Array.map(deployment.statuses, Struct.get('description'))];
        }),
        [['site/prod', '1.3.0', ['Awaiting sign-off: a manual run with target @acme/site, version 1.3.0, lane prod.']]],
      );
    });
  });

  it.effect.each([
    {
      build: {},
      builder: 'the task build',
    },
    {
      build: {
        buildTask: 'site',
      },
      builder: 'the task site',
    },
    {
      build: {
        buildScript: 'pages',
      },
      builder: 'the script pages',
    },
  ])('assembles the site by $builder in a dry run and deploys nothing', ({ build, builder }) => {
    return Effect.gen(function* () {
      const configFile = yield* siteRepository('1.3.0', {
        ...SITE_CONFIG,
        targets: [
          {
            ...build,
            kind: 'pages',
            outputDirectory: 'dist',
            workspace: '@acme/site',
          },
        ],
      });

      const world = yield* makeWorld();
      const before = yield* factsOf(world);

      const exit = yield* workflowRunOn(SITE_DRY_RUN)(world, configFile, 'run-1');

      assert.isTrue(Exit.isSuccess(exit));
      const facts = yield* factsOf(world);
      const writes = yield* writesOf(world);
      const state = yield* Ref.get(world.state);
      assert.deepStrictEqual(facts, before);
      assert.strictEqual(writes, 0);
      assert.deepStrictEqual(state.siteBuilds, [`@acme/site@1.3.0 by ${builder} under /widgets`]);
    });
  });
});
