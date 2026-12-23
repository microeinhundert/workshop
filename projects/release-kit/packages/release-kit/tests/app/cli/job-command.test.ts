import { NodeServices } from '@effect/platform-node';
import { assert, describe, layer } from '@effect/vitest';
import { commandRuns, temporaryDirectory } from '@microeinhundert/test-kit';
import { ConfigProvider, Effect, Inspectable, Option, Path, Record, Ref, type Schema } from 'effect';
import { TestConsole } from 'effect/testing';

import { releaseKitCommand } from '#src/app/cli/release-kit-command.ts';
import { Changesets } from '#src/shared/api/changesets.ts';
import { Runner } from '#src/shared/api/runner.ts';
import { shippedWorkflowFile } from '#src/shared/api/shipped-workflow.ts';
import { failureTag } from '#tests/helpers/approval-scenario.ts';
import { committedRepository } from '#tests/helpers/changesets-repository.ts';
import { makeWorld } from '#tests/helpers/fake-world.ts';
import { emptyReport, recordedRunner } from '#tests/helpers/recorded-runner.ts';
import { configModuleText, NAMED_SECRET_CONFIG, VALID_CONFIG } from '#tests/helpers/release-config-files.ts';
import { withWorldPlatforms } from '#tests/helpers/world-services.ts';

/**
 * The command line, run on the given arguments.
 */
const releaseKit = commandRuns(releaseKitCommand);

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
 * The environment of a job.
 */
type JobEnv = { readonly [Key in string]: string };

/**
 * A `release-kit job` call: its stage, the job's environment and the further arguments.
 */
interface JobCall {
  readonly env: JobEnv;
  readonly more: readonly string[];
  readonly stage: string;
}

/**
 * Runs `release-kit job <stage> --config <file>` and the given further arguments in a job of `acme/widgets` with the
 * given environment, against an empty world, and returns what it printed and reported, or its failure.
 */
const runJobWith = Effect.fn('runJobWith')(function* (config: Schema.Json, call: JobCall) {
  const path = yield* Path.Path;
  const root = yield* repositoryWith(config);
  const report = yield* emptyReport;
  const world = yield* makeWorld();

  const provider = ConfigProvider.fromEnv({
    env: {
      GITHUB_REPOSITORY: 'acme/widgets',
      ...call.env,
    },
  });

  const exit = yield* releaseKit(['job', call.stage, '--config', path.join(root, 'release.config.ts'), ...call.more]).pipe(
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
 * Runs `release-kit job <stage>` ({@link runJobWith}) on the valid configuration.
 */
const runJob = (stage: string, env: JobEnv, more: readonly string[] = []) => {
  return runJobWith(VALID_CONFIG, {
    env,
    more,
    stage,
  });
};

/**
 * Runs `release-kit job plan` ({@link runJobWith}).
 */
const runJobPlan = (env: JobEnv, config: Schema.Json = VALID_CONFIG) => {
  return runJobWith(config, {
    env,
    more: [],
    stage: 'plan',
  });
};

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
})('release-kit job', (it) => {
  it.effect("sets the plan and the later jobs' matrices as the job's outputs", () => {
    return Effect.gen(function* () {
      const run = yield* runJobPlan(PUSH);

      assert.strictEqual(run.exit._tag, 'Success');
      assert.sameMembers(Record.keys(run.report.outputs), ['deploy', 'dry-run', 'pages', 'plan', 'publish', 'release-secret', 'releases', 'verify']);
      assert.strictEqual(run.report.outputs.pages, '[]');
      assert.strictEqual(run.report.outputs.publish, '[{"lane":"prod","target":"@acme/widgets"}]');
      assert.strictEqual(run.report.outputs.deploy, '[{"lane":"prod","target":"@acme/widgets"}]');
      assert.strictEqual(run.report.outputs['release-secret'], '');
      assert.strictEqual(run.report.outputs.releases, 'true');
      assert.strictEqual(run.report.outputs['dry-run'], 'false');
      assert.strictEqual(run.report.outputs.verify, 'ci.yml');
    });
  });

  it.effect('hands the publish and deploy legs and the release job the token secret an npm target names', () => {
    return Effect.gen(function* () {
      const run = yield* runJobPlan(PUSH, NAMED_SECRET_CONFIG);

      assert.strictEqual(run.exit._tag, 'Success');
      assert.strictEqual(run.report.outputs.publish, '[{"lane":"prod","secret":"WIDGETS_NPM","target":"@acme/widgets"}]');
      assert.strictEqual(run.report.outputs.deploy, '[{"lane":"prod","secret":"WIDGETS_NPM","target":"@acme/widgets"}]');
      assert.strictEqual(run.report.outputs['release-secret'], 'WIDGETS_NPM');
    });
  });

  it.effect('says in the summary how each lane is approved, and warns of each setting that drifted from what setup makes', () => {
    return Effect.gen(function* () {
      const run = yield* runJobPlan(PUSH);

      assert.strictEqual(run.exit._tag, 'Success');
      assert.include(
        run.report.summary,
        '### Approval\n\n- `next` of `@acme/widgets`: a manual run of the release workflow or `release-kit deploy` signs it off\n- `prod` of `@acme/widgets`: npm two-factor approval of the staged publish (`release-kit approve`)\n- `staging` of `@acme/widgets`: no approval\n',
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

      assert.deepStrictEqual(failureTag(run.exit), Option.some('RunEventRefused'));
      assert.deepStrictEqual(run.report.outputs, {});
      assert.lengthOf(run.errors, 1);
      assert.include(Inspectable.toStringUnknown(run.errors[0]), "The manual run's `reject` input is `widgets`");
      assert.include(Inspectable.toStringUnknown(run.errors[0]), '\nFix: Run the workflow again with `reject` as ');
    });
  });

  it.effect('refuses a partial deploy before anything acts', () => {
    return Effect.gen(function* () {
      const run = yield* runJobPlan({
        ...MANUAL_RUN,
        RELEASE_KIT_TARGET: '@acme/widgets',
      });

      assert.deepStrictEqual(failureTag(run.exit), Option.some('RunEventRefused'));
      assert.deepStrictEqual(run.report.outputs, {});
      assert.include(Inspectable.toStringUnknown(run.errors[0]), '`version` and `lane` are missing');
    });
  });

  it.effect('refuses to run under a workflow file other than the one release-kit ships, naming the fix', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'release-kit.yml': 'name: release-kit\n',
      }).pipe(Effect.orDie);

      const run = yield* runJobPlan({
        ...PUSH,
        RELEASE_KIT_WORKFLOW: `${folder}/release-kit.yml`,
      });

      assert.deepStrictEqual(failureTag(run.exit), Option.some('WorkflowSkew'));
      assert.deepStrictEqual(run.report.outputs, {});
      assert.include(Inspectable.toStringUnknown(run.errors[0]), `${folder}/release-kit.yml, differs from the workflow release-kit`);
      assert.include(Inspectable.toStringUnknown(run.errors[0]), 'npx release-kit workflow');
    });
  });

  it.effect('refuses to run under a workflow file it cannot read, naming it', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({}).pipe(Effect.orDie);

      const run = yield* runJobPlan({
        ...PUSH,
        RELEASE_KIT_WORKFLOW: `${folder}/release-kit.yml`,
      });

      assert.deepStrictEqual(failureTag(run.exit), Option.some('WorkflowSkew'));
      assert.include(Inspectable.toStringUnknown(run.errors[0]), `cannot read the workflow file this job runs, ${folder}/release-kit.yml`);
    });
  });

  it.effect('runs under the workflow file it ships', () => {
    return Effect.gen(function* () {
      const shipped = yield* shippedWorkflowFile();

      const run = yield* runJobPlan({
        ...PUSH,
        RELEASE_KIT_WORKFLOW: shipped,
      });

      assert.strictEqual(run.exit._tag, 'Success');
    });
  });

  it.effect('takes an empty workflow file as none, as a job outside the reusable workflow has', () => {
    return Effect.gen(function* () {
      const run = yield* runJobPlan({
        ...PUSH,
        RELEASE_KIT_WORKFLOW: '',
      });

      assert.strictEqual(run.exit._tag, 'Success');
    });
  });

  describe('job site', () => {
    it.effect('skips the Pages steps where its target and lane deploy no site', () => {
      return Effect.gen(function* () {
        const run = yield* runJob('site', PUSH, ['--target', '@acme/widgets', '--lane', 'prod', '--out', 'site']);

        assert.strictEqual(run.exit._tag, 'Success');
        assert.deepStrictEqual(run.report.outputs, {
          deploy: 'false',
        });
      });
    });

    it.effect('deploys nothing in a dry run, saying so', () => {
      return Effect.gen(function* () {
        const run = yield* runJob(
          'site',
          {
            ...MANUAL_RUN,
            RELEASE_KIT_DRY_RUN: 'true',
          },
          ['--out', 'site'],
        );

        assert.strictEqual(run.exit._tag, 'Success');
        assert.deepStrictEqual(run.report.outputs, {
          deploy: 'false',
        });
        assert.deepStrictEqual(run.report.notices, ['A dry run writes nothing: the pages job did nothing.']);
      });
    });

    it.effect('marks no Deployment where the job deployed no site', () => {
      return Effect.gen(function* () {
        const run = yield* runJob('site-deployed', PUSH, ['--target', '@acme/widgets', '--lane', 'prod']);

        assert.strictEqual(run.exit._tag, 'Success');
        assert.deepStrictEqual(run.report.outputs, {});
      });
    });

    it.effect('marks no Deployment failed where the job deployed no site', () => {
      return Effect.gen(function* () {
        const run = yield* runJob('site-failed', PUSH, ['--target', '@acme/widgets', '--lane', 'prod']);

        assert.strictEqual(run.exit._tag, 'Success');
        assert.deepStrictEqual(run.report.outputs, {});
      });
    });
  });
});
