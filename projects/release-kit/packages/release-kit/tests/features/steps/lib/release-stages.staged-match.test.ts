import { assert, layer } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { Effect, Exit, Option, Predicate, Ref, Struct } from 'effect';

import { probeNpm, publishNpm } from '#src/features/kinds/lib/npm-kind.ts';
import type { PlannedRelease } from '#src/features/plan/model/release-plan.ts';
import type { NpmArtifact } from '#src/features/steps/model/artifact.ts';
import { StageIdSchema } from '#src/shared/model/npm-records.ts';
import { makeWorld, type RegistryEntry, RELEASED_COMMIT, type World } from '#tests/helpers/fake-world.ts';
import { decodedConfig } from '#tests/helpers/release-config-files.ts';
import { cutOffAfter, factsOf, uncut, WIDGETS_CONFIG, widgetsRepository, workflowRun } from '#tests/helpers/release-scenario.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';
import { inWorld } from '#tests/helpers/world-services.ts';

/**
 * `@acme/widgets` 1.3.0 staged under `latest` from the released commit as a tarball of other bytes than the run builds.
 */
const STAGED_ELSEWHERE: RegistryEntry = {
  distTag: 'latest',
  gitHead: RELEASED_COMMIT,
  integrity: 'sha512-another-build',
  shasum: 'sha1-another-build',
  stageId: StageIdSchema.make('stage-another-build'),
  status: 'staged',
};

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
 * The artifact this run's build made of {@link RELEASE}, of other bytes than {@link STAGED_ELSEWHERE}.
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
 * A world whose registry holds {@link STAGED_ELSEWHERE} and whose tag of the release points at the released commit.
 */
const taggedWorld = makeWorld((empty) => {
  return Struct.assign(empty, {
    registry: {
      '@acme/widgets': {
        '1.3.0': STAGED_ELSEWHERE,
      },
    },
    tags: {
      'widgets@1.3.0': RELEASED_COMMIT,
    },
  });
});

/**
 * The message of the failure a run ended with.
 */
const failureMessage = (exit: Exit.Exit<unknown, unknown>) => {
  return Option.flatMap(Exit.findErrorOption(exit), (error) => {
    if (!Predicate.hasProperty(error, 'message') || !Predicate.isString(error.message)) {
      return Option.none();
    }

    return Option.some(error.message);
  });
};

/**
 * Makes the staged `@acme/widgets` 1.3.0 a tarball of other bytes than a
 * rebuild packs, as a build that is not reproducible would have staged.
 */
const restageElsewhere = (state: World): World => {
  return Struct.assign(state, {
    registry: {
      '@acme/widgets': {
        '1.3.0': Struct.assign(STAGED_ELSEWHERE, {
          stageId: state.registry['@acme/widgets']?.['1.3.0']?.stageId ?? STAGED_ELSEWHERE.stageId,
        }),
      },
    },
  });
};

layer(SCENARIO_SERVICES)('Release stages over a staged version npm records by its tarball', (it) => {
  it.effect('counts a version staged as another tarball as done in a job without the build, where the release’s tag on the released commit vouches for it', () => {
    return Effect.gen(function* () {
      const config = yield* decodedConfig(WIDGETS_CONFIG);
      const world = yield* taggedWorld;

      const outcome = yield* probeNpm(config, RELEASE, Option.none()).pipe(inWorld(world, 'run-1'));

      assert.strictEqual(outcome, 'staged');
    });
  });

  it.effect('fails a version staged as another tarball in a job with the build, whatever its tag, naming the staged shasum', () => {
    return Effect.gen(function* () {
      const config = yield* decodedConfig(WIDGETS_CONFIG);
      const world = yield* taggedWorld;

      const failure = yield* publishNpm(config, RELEASE, ARTIFACT).pipe(inWorld(world, 'run-1'), Effect.flip);

      assert.strictEqual(failure._tag, 'VersionConflict');
      assert.strictEqual(failure.message, `@acme/widgets@1.3.0 is staged on the registry from a tarball of shasum sha1-another-build, but this run releases commit ${RELEASED_COMMIT}.`);
    });
  });

  it.effect('fails a full rerun whose rebuild packs other bytes than a run cut off after staging staged, naming the staged shasum', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');
      const world = yield* makeWorld();

      yield* cutOffAfter(world, 1);
      const cutOff = yield* workflowRun(world, configFile, 'run-1');
      yield* Ref.update(world.state, restageElsewhere);
      yield* uncut(world);
      const rerun = yield* workflowRun(world, configFile, 'run-1');

      assert.isTrue(Exit.hasInterrupts(cutOff));
      assertSome(failureMessage(rerun), `@acme/widgets@1.3.0 is staged on the registry from a tarball of shasum sha1-another-build, but this run releases commit ${RELEASED_COMMIT}.`);
      const facts = yield* factsOf(world);
      assert.deepStrictEqual(facts.tags, {});
    });
  });
});
