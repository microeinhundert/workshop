import { assert, describe, it } from '@effect/vitest';
import { Effect, Option, Struct } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import type { ObservedFiles, ObservedNpmTarget } from '#src/features/observe/model/observed-state.ts';
import { REJECTION_MARKER } from '#src/features/observe/model/rejection.ts';
import type { ReleaseEvent } from '#src/features/plan/model/release-event.ts';
import { type LaneRelease, planReleases, type ReleasePlan } from '#src/features/plan/model/release-plan.ts';
import type { Deployment, DeploymentStatus } from '#src/shared/model/github-records.ts';
import { deployed, REJECTING } from '#tests/helpers/files-plan-rows.ts';
import { FILES_TARGET, NPM_TARGET } from '#tests/helpers/files-targets.ts';
import { draftedFiles, FILES_CONFIG, observedFiles, unreleasedFiles } from '#tests/helpers/observed-files.ts';
import { DRAFT, PENDING_DEPLOYMENT, planOf, PUBLISHED, releasedNewer, STAGED, stateWith, TAGGED, UNRELEASED, WAITING } from '#tests/helpers/observed-widgets.ts';
import { decodedConfig, VALID_CONFIG } from '#tests/helpers/release-config-files.ts';
import { PUSH_TO_MAIN } from '#tests/helpers/release-scenario.ts';

/**
 * The widgets Project with an npm target and a `files` target of one workspace.
 */
const SHARED_CONFIG: ReleaseConfigInput = {
  ...FILES_CONFIG,
  lanes: {
    prod: {
      approval: true,
      source: 'release',
    },
  },
  targets: [
    {
      ...NPM_TARGET,
      tag: 'widgets@{version}',
    },
    {
      ...FILES_TARGET,
      tag: 'widgets@{version}',
    },
  ],
};

/**
 * npm's Deployment of 1.3.0 with the given statuses, newest first.
 */
const npmDeployment = (...statuses: readonly DeploymentStatus[]): Deployment => {
  return {
    ...PENDING_DEPLOYMENT,
    statuses,
  };
};

/**
 * 1.3.0 approved on npm, its draft still there, with its Deployment.
 */
const approvedWith = (deployment: Option.Option<Deployment>): ObservedNpmTarget => {
  return Struct.assign(UNRELEASED, {
    deployment,
    deployments: Option.toArray(deployment),
    registry: PUBLISHED,
    releases: [DRAFT],
    tag: TAGGED,
  });
};

/**
 * npm's Deployment of 1.3.0 once its approval was finished.
 */
const SUCCEEDED = npmDeployment({
  description: '',
  state: 'success',
});

/**
 * npm's 1.3.0 as a plan lists it where files are released with it.
 */
const WAITING_WITH_FILES: LaneRelease = {
  ...WAITING,
  withFiles: true,
};

/**
 * What a run finds of 1.3.0's files while its draft waits for the archive.
 */
const WAITING_DRAFT = deployed(draftedFiles('1.3.0', 'schema.json'), {
  description: '',
  state: 'pending',
});

/**
 * A row of the table: both targets as a run finds them, and what the plan lists of npm's.
 */
interface SharedRow {
  readonly config?: ReleaseConfigInput;
  readonly npm: ObservedNpmTarget;
  readonly plan: Partial<ReleasePlan>;
  readonly title: string;
}

/**
 * What a run plans from: both targets as it finds them, 1.3.0's files waiting unless a case says otherwise.
 */
interface SharedRun {
  readonly config?: ReleaseConfigInput;
  readonly event?: ReleaseEvent;
  readonly files?: ObservedFiles;
  readonly npm: ObservedNpmTarget;
}

/**
 * The plan of a Project whose npm and `files` targets share a workspace.
 */
const sharedPlan = Effect.fnUntraced(function* ({ config = SHARED_CONFIG, event = PUSH_TO_MAIN, files = WAITING_DRAFT, npm }: SharedRun) {
  const decoded = yield* decodedConfig(config);

  return planReleases(
    decoded,
    {
      ...stateWith(npm),
      files: [files],
    },
    event,
  );
});

describe('Release plan: an npm target beside a files target', () => {
  it.effect.each<SharedRow>([
    {
      npm: approvedWith(Option.some(PENDING_DEPLOYMENT)),
      plan: {
        approved: [WAITING_WITH_FILES],
      },
      title: 'finishes npm’s approval while the draft still waits for a file',
    },
    {
      npm: approvedWith(Option.none()),
      plan: {
        approved: [WAITING_WITH_FILES],
      },
      title: 'finishes it for a version whose run was cut off before its Deployment',
    },
    {
      npm: approvedWith(Option.some(SUCCEEDED)),
      plan: {},
      title: 'leaves the draft to the files once npm’s Deployment succeeded',
    },
    {
      npm: approvedWith(
        Option.some(
          npmDeployment({
            description: '',
            state: 'inactive',
          }),
        ),
      ),
      plan: {},
      title: 'leaves it to them once npm’s Deployment was superseded',
    },
    {
      config: VALID_CONFIG,
      npm: approvedWith(Option.some(SUCCEEDED)),
      plan: {
        approved: [WAITING],
      },
      title: 'publishes a leftover draft itself where the workspace has no files target',
    },
  ])('$title', ({ config = SHARED_CONFIG, npm, plan }) => {
    return Effect.gen(function* () {
      const planned = yield* sharedPlan({
        config,
        npm,
      });

      assert.deepStrictEqual(Struct.pick(planned, ['approved', 'superseded']), {
        approved: [],
        superseded: [],
        ...plan,
      });
    });
  });

  it.effect('says once why both targets hold a version back', () => {
    return Effect.gen(function* () {
      const decoded = yield* decodedConfig(SHARED_CONFIG);

      const plan = planReleases(
        decoded,
        {
          ...stateWith(UNRELEASED),
          bumped: ['@acme/widgets'],
          files: [observedFiles(unreleasedFiles('1.3.0'))],
        },
        PUSH_TO_MAIN,
      );

      assert.deepStrictEqual(plan, {
        ...planOf(),
        notices: ['@acme/widgets 1.3.0 is not released while pending changesets bump @acme/widgets: the release pull request versions them, and merging it releases the new version.'],
      });
    });
  });

  it.effect('counts a version a manual run rejects as rejected for both targets once npm freed it', () => {
    return Effect.gen(function* () {
      const freed = Struct.assign(approvedWith(Option.some(PENDING_DEPLOYMENT)), {
        registry: Option.none(),
      });

      const plan = yield* sharedPlan({
        event: REJECTING,
        npm: freed,
      });

      assert.deepStrictEqual(plan.rejected, [WAITING_WITH_FILES]);
      assert.deepStrictEqual(plan.rejectedFiles, [WAITING]);
    });
  });

  it.effect.each<{
    readonly npm: ObservedNpmTarget;
    readonly title: string;
  }>([
    {
      npm: Struct.assign(approvedWith(Option.some(PENDING_DEPLOYMENT)), {
        registry: STAGED,
      }),
      title: 'still staged',
    },
    {
      npm: approvedWith(Option.some(PENDING_DEPLOYMENT)),
      title: 'published',
    },
  ])('keeps the draft of a version a manual run rejects while npm holds it: $title', ({ npm }) => {
    return Effect.gen(function* () {
      const plan = yield* sharedPlan({
        event: REJECTING,
        npm,
      });

      assert.deepStrictEqual(plan.rejectedFiles, []);
    });
  });

  it.effect('keeps the draft of an earlier version a manual run rejects while npm holds it', () => {
    return Effect.gen(function* () {
      const earlier = Struct.assign(approvedWith(Option.some(PENDING_DEPLOYMENT)), {
        registry: STAGED,
      });

      const plan = yield* sharedPlan({
        event: REJECTING,
        npm: releasedNewer(earlier),
      });

      assert.deepStrictEqual(plan.rejectedFiles, []);
    });
  });

  it.effect('clears what npm’s rejection leaves of both targets', () => {
    return Effect.gen(function* () {
      const rejected = Struct.assign(
        approvedWith(
          Option.some(
            npmDeployment({
              description: REJECTION_MARKER,
              state: 'failure',
            }),
          ),
        ),
        {
          registry: Option.none(),
          rejected: true,
        },
      );

      const plan = yield* sharedPlan({
        files: {
          ...WAITING_DRAFT,
          npmPublished: false,
          rejected: true,
        },
        npm: rejected,
      });

      assert.deepStrictEqual(plan, {
        ...planOf(),
        notices: ['@acme/widgets 1.3.0 was rejected, so it is never staged again.', '@acme/widgets 1.3.0 was rejected, so its files are never released.'],
        rejected: [WAITING_WITH_FILES],
        rejectedFiles: [WAITING],
      });
    });
  });
});
