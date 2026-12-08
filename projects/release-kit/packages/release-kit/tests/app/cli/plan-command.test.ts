import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import type { FileTree } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, ConfigProvider, Effect, Path, Ref, type Schema, Struct } from 'effect';
import { Command } from 'effect/cli';
import { TestConsole } from 'effect/testing';

import { releaseKitCommand } from '#src/app/cli/release-kit-command.ts';
import { Changesets } from '#src/shared/api/changesets.ts';
import { Runner } from '#src/shared/api/runner.ts';
import { GitCommandFailed } from '#src/shared/model/git-failures.ts';
import { committedRepository } from '#tests/helpers/changesets-repository.ts';
import { EMPTY_CHANGESET, releasedPullRequest } from '#tests/helpers/checked-repository.ts';
import { type FakeWorld, makeWorld } from '#tests/helpers/fake-world.ts';
import { emptyReport, recordedRunner } from '#tests/helpers/recorded-runner.ts';
import { configModuleText, VALID_CONFIG } from '#tests/helpers/release-config-files.ts';
import { twoProjects } from '#tests/helpers/two-projects.ts';
import { type PortOverrides, withWorldPlatforms } from '#tests/helpers/world-services.ts';

/**
 * The command line, run on the given arguments.
 */
const releaseKit = Command.runWith(releaseKitCommand, {
  version: '0.0.0',
});

/**
 * A git repository of one npm workspace named `@acme/widgets` whose manifest names `acme/widgets`, with the given
 * release configuration at its root, committed.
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

  return yield* committedRepository(files);
});

/**
 * Where a case's plan runs: the world whose GitHub, npm and git it reads (an empty one unless given), with the case's
 * overrides.
 */
interface PlanWorld {
  readonly overrides?: PortOverrides;
  readonly world?: FakeWorld;
}

/**
 * Runs `release-kit plan --config <file>` in a job of the given repository, with a recording runner and console and
 * the world's GitHub, npm and git, and returns what it printed and reported, or its failure.
 */
const runPlan = Effect.fn('runPlan')(function* (configFile: string, env: { readonly [key: string]: string }, where: PlanWorld = {}) {
  const report = yield* emptyReport;
  const world = where.world ?? (yield* makeWorld());

  const provider = ConfigProvider.fromEnv({
    env,
  });

  const exit = yield* releaseKit(['plan', '--config', configFile]).pipe(
    Effect.provideService(Runner, recordedRunner(report)),
    Effect.provideServiceEffect(Changesets, Changesets.make),
    withWorldPlatforms(world, where.overrides),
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
      assert.deepStrictEqual(run.lines, ['{"approved":[],"awaitingApproval":[],"deploys":[],"drift":[],"notices":[],"project":"widgets","rejected":[],"releases":[],"signOffs":[],"superseded":[]}']);
      assert.deepStrictEqual(run.report, {
        annotations: [],
        notices: [],
        outputs: {
          plan: '{"approved":[],"awaitingApproval":[],"deploys":[],"drift":[],"notices":[],"project":"widgets","rejected":[],"releases":[],"signOffs":[],"superseded":[]}',
        },
        summary: '## Release plan of widgets\n\nNothing to release.\n',
      });
    });
  });

  it.effect('writes a notice naming each target whose feeding workspaces changed since its last release tag with no pending changeset', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const changed = yield* releasedPullRequest({
        'src/index.ts': 'export const widget = 2;\n',
      });

      const run = yield* runPlan(path.join(changed.root, 'release.config.ts'), JOB_ENV, changed);

      assert.strictEqual(run.exit._tag, 'Success');
      assert.deepStrictEqual(run.report.notices, ['`@acme/widgets` of the Project `widgets` changed since widgets@1.0.0 with no pending changeset covering it (src/index.ts): add a changeset naming it, or an empty one if the change should release nothing']);
    });
  });

  it.effect('writes no notice where a pending changeset covers the change, nothing changed since the release tag, or there is none', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const unchanged = yield* releasedPullRequest({});

      const covered = yield* releasedPullRequest({
        '.changeset/quiet-owls.md': EMPTY_CHANGESET,
        'src/index.ts': 'export const widget = 2;\n',
      });

      const untagged = yield* releasedPullRequest({
        'src/index.ts': 'export const widget = 2;\n',
      });

      yield* Ref.update(untagged.world.state, (state) => {
        return Struct.assign(state, {
          tags: {},
        });
      });

      const runs = yield* Effect.forEach(
        [covered, unchanged, untagged],
        (checkout) => {
          return runPlan(path.join(checkout.root, 'release.config.ts'), JOB_ENV, checkout);
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(
        Array.map(runs, (run) => {
          return run.report.notices;
        }),
        [[], [], []],
      );
    });
  });

  it.effect('still prints the plan where git cannot be read for its notices, saying so in a notice', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const changed = yield* releasedPullRequest({
        'src/index.ts': 'export const widget = 2;\n',
      });

      const run = yield* runPlan(path.join(changed.root, 'release.config.ts'), JOB_ENV, {
        overrides: {
          git: {
            nearestTag: () => {
              return Effect.fail(
                GitCommandFailed.make({
                  fix: 'Check out the repository.',
                  message: 'git found no checkout.',
                }),
              );
            },
          },
        },
        world: changed.world,
      });

      assert.strictEqual(run.exit._tag, 'Success');
      assert.deepStrictEqual(run.lines, ['{"approved":[],"awaitingApproval":[],"deploys":[],"drift":[],"notices":[],"project":"widgets","rejected":[],"releases":[],"signOffs":[],"superseded":[]}']);
      assert.deepStrictEqual(run.report.notices, ['release-kit could not tell whether `@acme/widgets` changed since its last release: git found no checkout.']);
    });
  });

  it.effect('turns a file git cannot read while judging the change into a notice, never reading it as absent', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const changed = yield* releasedPullRequest({
        'CHANGELOG.md': '# @acme/widgets\n',
      });

      const run = yield* runPlan(path.join(changed.root, 'release.config.ts'), JOB_ENV, {
        overrides: {
          git: {
            fileAt: () => {
              return Effect.fail(
                GitCommandFailed.make({
                  fix: 'Check out the full history.',
                  message: 'git could not read CHANGELOG.md.',
                }),
              );
            },
          },
        },
        world: changed.world,
      });

      assert.strictEqual(run.exit._tag, 'Success');
      assert.deepStrictEqual(run.report.notices, ['release-kit could not tell whether `@acme/widgets` changed since its last release: git could not read CHANGELOG.md.']);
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
