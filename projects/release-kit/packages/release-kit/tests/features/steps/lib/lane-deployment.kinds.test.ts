import { assert, layer } from '@effect/vitest';
import { Array, Effect, Struct } from 'effect';

import { laneDeployments, openOrNewDeployment } from '#src/features/steps/lib/lane-deployment.ts';
import type { Deployment, RecordedFile } from '#src/shared/model/github-records.ts';
import { makeWorld } from '#tests/helpers/fake-world.ts';
import { FILES_CONFIG, filesDeployment } from '#tests/helpers/observed-files.ts';
import { decodedConfig } from '#tests/helpers/release-config-files.ts';
import { factsOf } from '#tests/helpers/release-scenario.ts';
import { inJob, SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';

/**
 * The open Deployment into `prod` of the files of `@acme/widgets` 1.3.0.
 */
const OF_FILES = Struct.assign(filesDeployment('1.3.0', []), {
  id: 7,
});

/**
 * The open Deployment into `prod` of the npm package of the same version.
 */
const OF_PACKAGE: Deployment = {
  environment: 'widgets/prod',
  id: 8,
  payload: {
    handle: '@acme/widgets@1.3.0',
    run: 'run-1',
    target: '@acme/widgets',
    version: '1.3.0',
  },
  ref: 'widgets@1.3.0',
  statuses: [],
};

/**
 * The version either Deployment is of, in its lane.
 */
const VERSION = {
  lane: 'prod',
  tag: 'widgets@1.3.0',
  version: '1.3.0',
  workspace: '@acme/widgets',
};

/**
 * The files 1.3.0 is released with.
 */
const FILES: readonly RecordedFile[] = [
  {
    builder: 'workflow',
    name: 'schema.json',
  },
];

/**
 * A lane that holds a Deployment of each kind, and what a step of one kind sees of it.
 */
interface KindRow {
  readonly deployed: Parameters<typeof laneDeployments>[1];
  readonly seen: number;
  readonly title: string;
}

layer(SCENARIO_SERVICES)('Lane Deployments of a workspace with files', (it) => {
  it.effect.each<KindRow>([
    {
      deployed: VERSION,
      seen: 8,
      title: 'an npm or Pages target the Deployments that are of no files',
    },
    {
      deployed: {
        ...VERSION,
        files: FILES,
      },
      seen: 7,
      title: 'a files target its own Deployments alone',
    },
  ])('shows $title', ({ deployed, seen }) => {
    return Effect.gen(function* () {
      const config = yield* decodedConfig(FILES_CONFIG);

      const world = yield* makeWorld((empty) => {
        return Struct.assign(empty, {
          deployments: [OF_FILES, OF_PACKAGE],
        });
      });

      const found = yield* laneDeployments(config, deployed).pipe(inJob(world, 'run-1'));

      assert.deepStrictEqual(Array.map(found, Struct.get('id')), [seen]);
    });
  });

  it.effect('makes the files’ own Deployment beside an open one of the npm package, recording kind and files', () => {
    return Effect.gen(function* () {
      const config = yield* decodedConfig(FILES_CONFIG);

      const world = yield* makeWorld((empty) => {
        return Struct.assign(empty, {
          deployments: [OF_PACKAGE],
        });
      });

      const made = yield* openOrNewDeployment(
        config,
        {
          ...VERSION,
          files: FILES,
        },
        'widgets@1.3.0',
      ).pipe(inJob(world, 'run-1'));

      const { deployments } = yield* factsOf(world);
      assert.deepStrictEqual(made.payload, {
        files: FILES,
        handle: 'widgets@1.3.0',
        kind: 'files',
        run: 'run-1',
        target: '@acme/widgets',
        version: '1.3.0',
      });
      assert.lengthOf(deployments, 2);
    });
  });
});
