import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { ConfigProvider, Effect, Path, Record, Ref, type Schema } from 'effect';
import { Command } from 'effect/cli';
import { TestConsole } from 'effect/testing';

import { releaseKitCommand } from '#src/app/cli/release-kit-command.ts';
import { Changesets } from '#src/shared/api/changesets.ts';
import { Runner } from '#src/shared/api/runner.ts';
import { committedRepository } from '#tests/helpers/changesets-repository.ts';
import { makeWorld } from '#tests/helpers/fake-world.ts';
import { emptyReport, recordedRunner } from '#tests/helpers/recorded-runner.ts';
import { configModuleText, VALID_CONFIG } from '#tests/helpers/release-config-files.ts';
import { withWorldPlatforms } from '#tests/helpers/world-services.ts';

/**
 * The command line, run on the given arguments.
 */
const releaseKit = Command.runWith(releaseKitCommand, {
  version: '0.0.0',
});

/**
 * A git repository of one npm workspace named `@acme/widgets` whose manifest names `acme/widgets`, at 1.0.0, with the
 * given release configuration at its root, committed.
 */
const repositoryWith = Effect.fn('repositoryWith')(function* (config: Schema.Json) {
  return yield* committedRepository({
    'package.json': {
      name: '@acme/widgets',
      repository: {
        type: 'git',
        url: 'git+https://github.com/acme/widgets.git',
      },
      version: '1.0.0',
    },
    'release.config.ts': yield* configModuleText(config),
  });
});

/**
 * Runs `release-kit job plan --config <file>` in a job of `acme/widgets` with the given environment, against an empty
 * world, and returns what it printed and reported, or its failure.
 */
const runJobPlan = Effect.fn('runJobPlan')(function* (env: { readonly [key: string]: string }) {
  const path = yield* Path.Path;
  const root = yield* repositoryWith(VALID_CONFIG);
  const report = yield* emptyReport;
  const world = yield* makeWorld();

  const provider = ConfigProvider.fromEnv({
    env: {
      GITHUB_REPOSITORY: 'acme/widgets',
      ...env,
    },
  });

  const exit = yield* releaseKit(['job', 'plan', '--config', path.join(root, 'release.config.ts')]).pipe(
    Effect.provideService(Runner, recordedRunner(report)),
    Effect.provideServiceEffect(Changesets, Changesets.make),
    withWorldPlatforms(world),
    Effect.provideService(ConfigProvider.ConfigProvider, provider),
    Effect.exit,
  );

  return {
    errors: yield* TestConsole.errorLines,
    exit,
    report: yield* Ref.get(report),
  };
});

/**
 * A push to `main`.
 */
const PUSH = {
  GITHUB_EVENT_NAME: 'push',
  GITHUB_REF_NAME: 'main',
};

/**
 * A manual run on `main`.
 */
const MANUAL_RUN = {
  GITHUB_EVENT_NAME: 'workflow_dispatch',
  GITHUB_REF_NAME: 'main',
};

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('release-kit job plan', (it) => {
  it.effect("sets the plan and the later jobs' matrices as the job's outputs", () => {
    return Effect.gen(function* () {
      const run = yield* runJobPlan(PUSH);

      assert.strictEqual(run.exit._tag, 'Success');
      assert.sameMembers(Record.keys(run.report.outputs), ['deploy', 'dry-run', 'plan', 'publish', 'releases', 'verify']);
      assert.strictEqual(run.report.outputs.publish, '[{"lane":"prod","target":"@acme/widgets"}]');
      assert.strictEqual(run.report.outputs.deploy, '[{"lane":"prod","target":"@acme/widgets"}]');
      assert.strictEqual(run.report.outputs.releases, 'true');
      assert.strictEqual(run.report.outputs['dry-run'], 'false');
      assert.strictEqual(run.report.outputs.verify, 'ci.yml');
    });
  });

  it.effect('says in the summary how each lane is approved, and warns of each setting that drifted from what setup makes', () => {
    return Effect.gen(function* () {
      const run = yield* runJobPlan(PUSH);

      assert.strictEqual(run.exit._tag, 'Success');
      assert.include(
        run.report.summary,
        '### Approval\n\n- `next` of `@acme/widgets`: a manual run signs it off (`release-kit deploy`)\n- `prod` of `@acme/widgets`: npm two-factor approval of the staged publish (`release-kit approve`)\n- `staging` of `@acme/widgets`: no approval\n',
      );
      assert.include(run.report.warnings, 'GitHub settings drifted from what `release-kit setup` makes: immutable releases are off.');
    });
  });

  it.effect('says a manual dry run is one, for the jobs that write to skip their writes', () => {
    return Effect.gen(function* () {
      const run = yield* runJobPlan({
        ...MANUAL_RUN,
        RELEASE_KIT_DRY_RUN: 'true',
      });

      assert.strictEqual(run.exit._tag, 'Success');
      assert.strictEqual(run.report.outputs['dry-run'], 'true');
    });
  });

  it.effect('refuses a malformed manual run input before anything acts, naming the input and the fix', () => {
    return Effect.gen(function* () {
      const run = yield* runJobPlan({
        ...MANUAL_RUN,
        RELEASE_KIT_REJECT: 'widgets',
      });

      assert.strictEqual(run.exit._tag, 'Failure');
      assert.deepStrictEqual(run.report.outputs, {});
      assert.lengthOf(run.errors, 1);
      assert.include(String(run.errors[0]), "The manual run's `reject` input is `widgets`");
      assert.include(String(run.errors[0]), '\nFix: Run the workflow again with `reject` as ');
    });
  });

  it.effect('refuses a partial deploy before anything acts', () => {
    return Effect.gen(function* () {
      const run = yield* runJobPlan({
        ...MANUAL_RUN,
        RELEASE_KIT_TARGET: '@acme/widgets',
      });

      assert.strictEqual(run.exit._tag, 'Failure');
      assert.deepStrictEqual(run.report.outputs, {});
      assert.include(String(run.errors[0]), '`version` and `lane` are missing');
    });
  });

  it.effect('refuses to run under a reusable workflow of another release-kit version', () => {
    return Effect.gen(function* () {
      const run = yield* runJobPlan({
        ...PUSH,
        RELEASE_KIT_WORKFLOW_VERSION: '9.9.9',
      });

      assert.strictEqual(run.exit._tag, 'Failure');
      assert.deepStrictEqual(run.report.outputs, {});
      assert.include(String(run.errors[0]), 'runs under the reusable workflow of release-kit 9.9.9');
    });
  });

  it.effect('takes an empty workflow version as none, as a job outside the reusable workflow has', () => {
    return Effect.gen(function* () {
      const run = yield* runJobPlan({
        ...PUSH,
        RELEASE_KIT_WORKFLOW_VERSION: '',
      });

      assert.strictEqual(run.exit._tag, 'Success');
    });
  });
});
