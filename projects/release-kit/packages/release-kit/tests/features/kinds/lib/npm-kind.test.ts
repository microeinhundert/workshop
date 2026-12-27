import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Ref, Struct } from 'effect';

import { publishNpm } from '#src/features/kinds/lib/npm-kind.ts';
import type { PlannedRelease } from '#src/features/plan/model/release-plan.ts';
import type { NpmArtifact } from '#src/features/steps/model/artifact.ts';
import { StageIdSchema } from '#src/shared/model/npm-records.ts';
import { worldNpm } from '#tests/helpers/fake-npm.ts';
import { makeWorld, type RegistryEntry, RELEASED_COMMIT } from '#tests/helpers/fake-world.ts';
import { decodedConfig } from '#tests/helpers/release-config-files.ts';
import { REJECTED_DEPLOYMENT, WIDGETS_CONFIG } from '#tests/helpers/release-scenario.ts';
import { staleOnce } from '#tests/helpers/stale-reads.ts';
import { inWorld } from '#tests/helpers/world-services.ts';

/**
 * The staging of `@acme/widgets` 1.3.0 into `prod` from {@link RELEASED_COMMIT}.
 */
const RELEASE: PlannedRelease = {
  commit: RELEASED_COMMIT,
  distTag: 'latest',
  kind: 'npm',
  lane: 'prod',
  prerelease: false,
  steps: ['Build', 'Publish', 'Tag', 'GitHubRelease'],
  tag: 'widgets@1.3.0',
  version: '1.3.0',
  workspace: '@acme/widgets',
};

/**
 * The artifact the build stage made for {@link RELEASE}.
 */
const ARTIFACT: NpmArtifact = {
  commit: RELEASED_COMMIT,
  kind: 'npm',
  tarball: {
    file: '/build/acme-widgets-1.3.0.tgz',
    gitHead: RELEASED_COMMIT,
    integrity: 'sha512-this-run',
    name: '@acme/widgets',
    shasum: 'sha1-this-run',
    version: '1.3.0',
  },
  version: '1.3.0',
  workspace: '@acme/widgets',
};

/**
 * `@acme/widgets` 1.3.0 staged from the given commit by another run, as a tarball of the given `shasum`.
 */
const stagedBy = (commit: string, shasum: string): RegistryEntry => {
  return {
    distTag: 'latest',
    gitHead: commit,
    integrity: 'sha512-other-run',
    shasum,
    stageId: StageIdSchema.make('stage-other'),
    status: 'staged',
  };
};

layer(NodeServices.layer)('npm kind', (it) => {
  it.effect('refuses to stage a version whose rejection was recorded after the plan was made', () => {
    return Effect.gen(function* () {
      const config = yield* decodedConfig(WIDGETS_CONFIG);

      const world = yield* makeWorld((empty) => {
        return Struct.assign(empty, {
          deployments: [REJECTED_DEPLOYMENT],
        });
      });

      const outcome = yield* publishNpm(config, RELEASE, ARTIFACT).pipe(inWorld(world, 'run-1'));

      assert.strictEqual(outcome, 'refused');
      assert.deepStrictEqual((yield* Ref.get(world.state)).registry, {});
    });
  });

  it.effect('refuses to stage a tagged version the registry lacks, which npm freed on rejection', () => {
    return Effect.gen(function* () {
      const config = yield* decodedConfig(WIDGETS_CONFIG);

      const world = yield* makeWorld((empty) => {
        return Struct.assign(empty, {
          tags: {
            'widgets@1.3.0': RELEASED_COMMIT,
          },
        });
      });

      const outcome = yield* publishNpm(config, RELEASE, ARTIFACT).pipe(inWorld(world, 'run-1'));

      assert.strictEqual(outcome, 'refused');
      assert.deepStrictEqual((yield* Ref.get(world.state)).registry, {});
    });
  });

  it.effect('counts a version another run staged as the same tarball between probe and write as done', () => {
    return Effect.gen(function* () {
      const config = yield* decodedConfig(WIDGETS_CONFIG);

      const world = yield* makeWorld((empty) => {
        return Struct.assign(empty, {
          registry: {
            '@acme/widgets': {
              '1.3.0': stagedBy(RELEASED_COMMIT, ARTIFACT.tarball.shasum),
            },
          },
        });
      });

      const npm = yield* worldNpm(world);
      const version = yield* staleOnce(npm.version);

      const outcome = yield* publishNpm(config, RELEASE, ARTIFACT).pipe(
        inWorld(world, 'run-1', {
          npm: {
            version,
          },
        }),
      );

      assert.strictEqual(outcome, 'staged');
      assert.strictEqual((yield* Ref.get(world.state)).registry['@acme/widgets']?.['1.3.0']?.stageId, 'stage-other');
    });
  });

  it.effect('fails a version another run staged as another tarball between probe and write, naming its shasum', () => {
    return Effect.gen(function* () {
      const config = yield* decodedConfig(WIDGETS_CONFIG);

      const world = yield* makeWorld((empty) => {
        return Struct.assign(empty, {
          registry: {
            '@acme/widgets': {
              '1.3.0': stagedBy(RELEASED_COMMIT, 'sha1-other-run'),
            },
          },
        });
      });

      const npm = yield* worldNpm(world);
      const version = yield* staleOnce(npm.version);

      const failure = yield* publishNpm(config, RELEASE, ARTIFACT).pipe(
        inWorld(world, 'run-1', {
          npm: {
            version,
          },
        }),
        Effect.flip,
      );

      assert.strictEqual(failure._tag, 'VersionConflict');
      assert.strictEqual(failure.message, `@acme/widgets@1.3.0 is staged on the registry from a tarball of shasum sha1-other-run, but this run releases commit ${RELEASED_COMMIT}.`);
    });
  });
});
