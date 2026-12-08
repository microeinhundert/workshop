import { assert, describe, it } from '@effect/vitest';
import { Array, ConfigProvider, Effect, Predicate } from 'effect';

import { runEvent } from '#src/features/plan/api/run-event.ts';
import { type ReleaseEvent, ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';
import { decodedConfig, VALID_CONFIG } from '#tests/helpers/release-config-files.ts';

/**
 * The event of a job with the given environment, or the message and fix of its refusal.
 */
const eventIn = Effect.fn('eventIn')(function* (env: { readonly [Name in string]: string }) {
  const config = yield* decodedConfig(VALID_CONFIG);

  const read = runEvent(config).pipe(
    Effect.provideService(
      ConfigProvider.ConfigProvider,
      ConfigProvider.fromEnv({
        env,
      }),
    ),
  );

  return yield* Effect.match(read, {
    onFailure: (refusal) => {
      return {
        refused: `${refusal.message}\nFix: ${refusal.fix}`,
      };
    },
    onSuccess: (event) => {
      return {
        event,
      };
    },
  });
});

/**
 * A manual run's environment on `main` with the given inputs.
 */
const manualRun = (inputs: { readonly [Name in string]: string }) => {
  return {
    GITHUB_EVENT_NAME: 'workflow_dispatch',
    GITHUB_REF_NAME: 'main',
    ...inputs,
  };
};

/**
 * A row of the event table: the job's environment and the event it reads.
 */
interface EventRow {
  readonly env: { readonly [Name in string]: string };
  readonly event: ReleaseEvent;
  readonly title: string;
}

/**
 * A row of the refusal table: the job's environment and what its refusal must say.
 */
interface RefusalRow {
  readonly env: { readonly [Name in string]: string };
  readonly says: readonly string[];
  readonly title: string;
}

describe('The run event', () => {
  it.effect.each<EventRow>([
    {
      env: {
        GITHUB_EVENT_NAME: 'push',
        GITHUB_REF_NAME: 'main',
      },
      event: ReleaseEventSchema.cases.push.make({
        branch: 'main',
      }),
      title: 'reads a push to its branch',
    },
    {
      env: manualRun({
        RELEASE_KIT_DRY_RUN: 'false',
        RELEASE_KIT_LANE: '',
        RELEASE_KIT_REJECT: '',
        RELEASE_KIT_TARGET: '',
        RELEASE_KIT_VERSION: '',
      }),
      event: ReleaseEventSchema.cases.dispatch.make({
        branch: 'main',
      }),
      title: "reads a manual run's empty inputs and an unticked dry run as absent",
    },
    {
      env: manualRun({
        RELEASE_KIT_DRY_RUN: 'true',
        RELEASE_KIT_LANE: 'next',
        RELEASE_KIT_TARGET: '@acme/widgets',
        RELEASE_KIT_VERSION: '1.2.0',
      }),
      event: ReleaseEventSchema.cases.dispatch.make({
        branch: 'main',
        deploy: {
          lane: 'next',
          version: {
            version: '1.2.0',
            workspace: '@acme/widgets',
          },
        },
        dryRun: true,
      }),
      title: "reads a manual run's inputs",
    },
    {
      env: manualRun({
        RELEASE_KIT_REJECT: '@acme/widgets@1.2.0',
      }),
      event: ReleaseEventSchema.cases.dispatch.make({
        branch: 'main',
        reject: {
          version: '1.2.0',
          workspace: '@acme/widgets',
        },
      }),
      title: 'decodes a `reject` reference',
    },
  ])('$title', ({ env, event }) => {
    return Effect.gen(function* () {
      const read = yield* eventIn(env);

      assert.deepStrictEqual(read, {
        event,
      });
    });
  });

  it.effect.each<RefusalRow>([
    {
      env: manualRun({
        RELEASE_KIT_REJECT: '@acme/widgets',
      }),
      says: ["The manual run's `reject` input is `@acme/widgets`", 'Fix: Run the workflow again with `reject` as <package>@<version>, such as @acme/widgets@1.2.0'],
      title: 'refuses a malformed `reject` input, naming it and the fix',
    },
    {
      env: manualRun({
        RELEASE_KIT_LANE: 'prod',
        RELEASE_KIT_TARGET: '@acme/widgets',
        RELEASE_KIT_VERSION: 'latest',
      }),
      says: ["The manual run's `version` input is `latest`", 'Fix: Run the workflow again with `version` as a semantic version, such as 1.2.0'],
      title: 'refuses a malformed `version` input, naming it and the fix',
    },
    {
      env: manualRun({
        RELEASE_KIT_DRY_RUN: 'yes',
      }),
      says: ["The manual run's `dry-run` input is `yes`"],
      title: 'refuses a `dry-run` input that is no boolean',
    },
    {
      env: manualRun({
        RELEASE_KIT_VERSION: '1.2.0',
      }),
      says: ['release-kit cannot run widgets with these manual run inputs: `target`, `version` and `lane` go together, naming the version to deploy into the lane: `target` and `lane` are missing.', 'Fix: Run the workflow again with inputs that fit together'],
      title: 'refuses inputs that do not fit together',
    },
    {
      env: {
        GITHUB_EVENT_NAME: 'pull_request',
        GITHUB_REF_NAME: '7/merge',
      },
      says: ['release-kit does not release on a `pull_request` event'],
      title: 'refuses an event it does not take',
    },
    {
      env: {},
      says: ['GITHUB_EVENT_NAME', 'Fix: '],
      title: 'refuses a run outside a job, naming the variables to set',
    },
  ])('$title', ({ env, says }) => {
    return Effect.gen(function* () {
      const read = yield* eventIn(env);

      assert.isTrue(Predicate.hasProperty(read, 'refused'));

      Array.forEach(says, (text) => {
        assert.include(Predicate.hasProperty(read, 'refused') ? read.refused : '', text);
      });
    });
  });
});
