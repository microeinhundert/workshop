import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { type FileTree, temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { ConfigProvider, Effect, Path, Ref, type Schema } from 'effect';
import { Command } from 'effect/cli';
import { TestConsole } from 'effect/testing';

import { releaseKitCommand } from '#src/app/cli/release-kit-command.ts';
import { Changesets } from '#src/shared/api/changesets.ts';
import { Runner } from '#src/shared/api/runner.ts';
import { emptyReport, recordedRunner } from '#tests/helpers/recorded-runner.ts';
import { configModuleText, VALID_CONFIG } from '#tests/helpers/release-config-files.ts';
import { twoProjects } from '#tests/helpers/two-projects.ts';

/**
 * The command line, run on the given arguments.
 */
const releaseKit = Command.runWith(releaseKitCommand, {
  version: '0.0.0',
});

/**
 * A repository of one npm workspace named `@acme/widgets` whose manifest names `acme/widgets`, with the given release
 * configuration at its root.
 */
const repositoryWith = Effect.fn('repositoryWith')(function* (config: Schema.Json) {
  const files: FileTree = {
    'package.json': {
      name: '@acme/widgets',
      repository: {
        type: 'git',
        url: 'git+https://github.com/acme/widgets.git',
      },
      version: '1.0.0',
    },
    'release.config.ts': yield* configModuleText(config),
  };

  return yield* temporaryDirectory(files).pipe(Effect.orDie);
});

/**
 * Runs `release-kit plan --config <file>` in a job of the given repository, with a recording runner and console, and
 * returns what it printed and reported, or its failure.
 */
const runPlan = Effect.fn('runPlan')(function* (configFile: string, env: { readonly [key: string]: string }) {
  const report = yield* emptyReport;

  const provider = ConfigProvider.fromEnv({
    env,
  });

  const exit = yield* releaseKit(['plan', '--config', configFile]).pipe(
    Effect.provideService(Runner, recordedRunner(report)),
    Effect.provideServiceEffect(Changesets, Changesets.make),
    Effect.provideService(ConfigProvider.ConfigProvider, provider),
    Effect.exit,
  );

  const errors = yield* TestConsole.errorLines;
  const lines = yield* TestConsole.logLines;
  const reported = yield* Ref.get(report);

  return {
    errors,
    exit,
    lines,
    report: reported,
  };
});

/**
 * The environment of a GitHub Actions job of the `acme/widgets` repository.
 */
const JOB_ENV = {
  GITHUB_REPOSITORY: 'acme/widgets',
};

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('release-kit plan', (it) => {
  it.effect('prints an empty plan for a valid configuration and reports it as the job output and summary', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* repositoryWith(VALID_CONFIG);

      const run = yield* runPlan(path.join(root, 'release.config.ts'), JOB_ENV);

      assert.strictEqual(run.exit._tag, 'Success');
      assert.deepStrictEqual(run.lines, ['{"awaitingApproval":[],"notices":[],"project":"widgets","releases":[]}']);
      assert.deepStrictEqual(run.report, {
        outputs: {
          plan: '{"awaitingApproval":[],"notices":[],"project":"widgets","releases":[]}',
        },
        summary: '## Release plan of widgets\n\nNothing to release.\n',
      });
    });
  });

  it.effect('fails a broken configuration before anything runs, printing the field and the fix', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* repositoryWith({
        ...VALID_CONFIG,
        prerelease: 'beta',
      });

      const run = yield* runPlan(path.join(root, 'release.config.ts'), JOB_ENV);

      assert.strictEqual(run.exit._tag, 'Failure');
      assert.deepStrictEqual(run.lines, []);
      assert.deepStrictEqual(run.report.outputs, {});
      assert.lengthOf(run.errors, 1);
      assert.include(String(run.errors[0]), '`prerelease` is `beta`');
      assert.include(String(run.errors[0]), '\nFix: Correct ');
    });
  });

  it.effect('fails outside a job without a repository to compare the manifests with, naming the variable to set', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* repositoryWith(VALID_CONFIG);

      const run = yield* runPlan(path.join(root, 'release.config.ts'), {});

      assert.strictEqual(run.exit._tag, 'Failure');
      assert.include(String(run.errors[0]), 'GITHUB_REPOSITORY');
      assert.include(String(run.errors[0]), '\nFix: ');
    });
  });

  it.effect('fails an npm target whose manifest names another repository', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* repositoryWith(VALID_CONFIG);

      const run = yield* runPlan(path.join(root, 'release.config.ts'), {
        GITHUB_REPOSITORY: 'acme/gadgets',
      });

      assert.strictEqual(run.exit._tag, 'Failure');
      assert.include(String(run.errors[0]), 'release-kit releases from `acme/gadgets`');
    });
  });

  it.effect('refuses a changeset spanning two Projects of the shared `.changeset/`, printing the problem and the fix once', () => {
    return Effect.gen(function* () {
      const files = yield* twoProjects({
        '.changeset/wide-elks.md': "---\n'@acme/widgets': patch\n'@acme/gadgets': patch\n---\n\nBoth.\n",
      });

      const run = yield* runPlan(files.widgets, JOB_ENV);

      assert.strictEqual(run.exit._tag, 'Failure');
      assert.deepStrictEqual(run.lines, []);
      assert.lengthOf(run.errors, 1);
      assert.include(String(run.errors[0]), 'The changeset `wide-elks` names packages of two Projects');
      assert.include(String(run.errors[0]), '\nFix: ');
    });
  });

  it.effect("fails an invalid `.changeset/config.json`, printing Changesets' problem and the fix once", () => {
    return Effect.gen(function* () {
      const files = yield* twoProjects({
        '.changeset/config.json': {
          access: 'everyone',
        },
        '.changeset/flat-widgets.md': "---\n'@acme/widgets': minor\n---\n\nWidgets fold flat.\n",
      });

      const run = yield* runPlan(files.widgets, JOB_ENV);

      assert.strictEqual(run.exit._tag, 'Failure');
      assert.deepStrictEqual(run.lines, []);
      assert.lengthOf(run.errors, 1);
      assert.include(String(run.errors[0]), '`.changeset/config.json` is invalid');
      assert.include(String(run.errors[0]), '\nFix: Make `.changeset/config.json` a valid Changesets configuration');
    });
  });
});
