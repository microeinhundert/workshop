import { Array, Effect, Option, pipe, Record, Ref, Result, type Schema, String } from 'effect';

import { ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';
import { type FakeWorld, makeWorld, type World } from '#tests/helpers/fake-world.ts';
import { approveOnNpm, checkoutVersion, factsOf, WIDGETS_CONFIG, widgetsRepository, workflowRun } from '#tests/helpers/release-scenario.ts';
import { workflowRunOn } from '#tests/helpers/workflow-jobs.ts';

/**
 * The commit each released version of `@acme/widgets` is made from in a lane scenario.
 */
const commitOf = (index: number) => {
  return `c0ffee00000000000000000000000000000001${pipe(`${index}`, String.padStart(2, '0'))}`;
};

/**
 * A world where each of the given versions of `@acme/widgets` was staged, approved on npm and finished by release-kit,
 * one after the other, its configuration file, and how many runs were made. The last version is the intended release
 * of the first lane.
 */
export const releasedWorld = Effect.fnUntraced(function* (versions: readonly [string, ...string[]], config: Schema.Json = WIDGETS_CONFIG) {
  const configFile = yield* widgetsRepository(versions[0], config);
  const world = yield* makeWorld();

  yield* Effect.forEach(
    versions,
    (version, index) => {
      return Effect.gen(function* () {
        yield* checkoutVersion(world, configFile, {
          commit: commitOf(index),
          version,
        });

        yield* workflowRun(world, configFile, `release-${version}`);
        yield* approveOnNpm(world, version);
        yield* workflowRun(world, configFile, `finish-${version}`);
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return {
    configFile,
    world,
  };
});

/**
 * A person moves a dist-tag of `@acme/widgets` by hand (`npm dist-tag add`), outside release-kit.
 */
export const moveByHand = (world: FakeWorld, distTag: string, version: string) => {
  return Ref.update(world.state, (state): World => {
    const tags = Option.getOrElse(Record.get(state.distTags, '@acme/widgets'), Record.empty<string, string>);

    return {
      ...state,
      distTags: Record.set(state.distTags, '@acme/widgets', Record.set(tags, distTag, version)),
    };
  });
};

/**
 * A person records a successful Deployment of `@acme/widgets` in a lane by hand, outside release-kit, whatever its
 * version reads.
 */
export const deployedByHand = (world: FakeWorld, lane: string, version: string) => {
  return Ref.update(world.state, (state): World => {
    return {
      ...state,
      deployments: Array.append(state.deployments, {
        environment: `widgets/${lane}`,
        id: 900 + state.deployments.length,
        payload: {
          handle: `@acme/widgets@${version}`,
          run: 'by-hand',
          target: '@acme/widgets',
          version,
        },
        ref: `widgets@${version}`,
        statuses: [
          {
            description: 'Deployed by hand',
            state: 'success',
          },
        ],
      }),
    };
  });
};

/**
 * A manual run of the release workflow on `main` deploying a version of `@acme/widgets` to a lane.
 */
export const deployRunOf = (lane: string, version: string) => {
  return workflowRunOn(
    ReleaseEventSchema.cases.dispatch.make({
      branch: 'main',
      deploy: {
        lane,
        version: {
          version,
          workspace: '@acme/widgets',
        },
      },
    }),
  );
};

/**
 * The dist-tags of `@acme/widgets` in the world now.
 */
export const distTagsOf = Effect.fnUntraced(function* (world: FakeWorld) {
  const facts = yield* factsOf(world);

  return Option.getOrElse(Record.get(facts.distTags, '@acme/widgets'), Record.empty<string, string>);
});

/**
 * Each Deployment of the world in a lane as `[version, newest state]`, oldest first.
 */
export const laneHistory = Effect.fnUntraced(function* (world: FakeWorld, lane: string) {
  const facts = yield* factsOf(world);

  return Array.filterMap(facts.deployments, (deployment) => {
    if (deployment.environment !== `widgets/${lane}`) {
      return Result.failVoid;
    }

    const state = pipe(
      Array.head(deployment.statuses),
      Option.map((status) => {
        return status.state;
      }),
      Option.getOrUndefined,
    );

    return Result.succeed([deployment.payload.version, state]);
  });
});

/**
 * A world where `@acme/widgets` 1.3.0 was staged and still awaits approval while 1.4.0, staged after it, was approved
 * and finished, so 1.4.0 is `prod`'s intended release; and its configuration file.
 */
export const overtakenWorld = Effect.fnUntraced(function* () {
  const configFile = yield* widgetsRepository('1.3.0');
  const world = yield* makeWorld();
  yield* workflowRun(world, configFile, 'run-1');
  yield* checkoutVersion(world, configFile, {
    commit: commitOf(14),
    version: '1.4.0',
  });
  yield* workflowRun(world, configFile, 'run-2');
  yield* approveOnNpm(world, '1.4.0');
  yield* workflowRun(world, configFile, 'run-3');

  return {
    configFile,
    world,
  };
});
