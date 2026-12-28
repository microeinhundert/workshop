import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Inspectable, Option, Path, Ref, Struct } from 'effect';

import { GitCommandFailed } from '#src/shared/model/git-failures.ts';
import { failureTag } from '#tests/helpers/approval-scenario.ts';
import { checkIn, EMPTY_CHANGESET, messageOf, releasedPullRequest } from '#tests/helpers/checked-repository.ts';
import { JOB_ENV, repositoryWith, runPlan } from '#tests/helpers/plan-command-run.ts';
import { VALID_CONFIG } from '#tests/helpers/release-config-files.ts';
import { twoProjects } from '#tests/helpers/two-projects.ts';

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
      assert.deepStrictEqual(run.lines, [
        '{"approved":[],"awaitingApproval":[],"deploys":[],"drift":[],"filePublications":[],"fileReleases":[],"notices":[],"project":"widgets","rejected":[],"rejectedFiles":[],"releases":[],"signOffs":[],"siteDeploys":[],"siteReleases":[],"superseded":[],"waitingFiles":[]}',
      ]);
      assert.deepStrictEqual(run.report, {
        annotations: [],
        notices: [],
        outputs: {
          plan: '{"approved":[],"awaitingApproval":[],"deploys":[],"drift":[],"filePublications":[],"fileReleases":[],"notices":[],"project":"widgets","rejected":[],"rejectedFiles":[],"releases":[],"signOffs":[],"siteDeploys":[],"siteReleases":[],"superseded":[],"waitingFiles":[]}',
        },
        summary:
          '## Release plan of widgets\n\nNothing to release.\n\n### Approval\n\n- `next` of `@acme/widgets`: a manual run of the release workflow or `release-kit deploy` signs it off\n- `prod` of `@acme/widgets`: npm two-factor approval of the staged publish (`release-kit approve`)\n- `staging` of `@acme/widgets`: no approval\n',
        warnings: [
          'GitHub settings drifted from what `release-kit setup` makes: the environment `widgets/next` does not exist.',
          'GitHub settings drifted from what `release-kit setup` makes: the environment `widgets/prod` does not exist.',
          'GitHub settings drifted from what `release-kit setup` makes: the environment `widgets/staging` does not exist.',
          'GitHub settings drifted from what `release-kit setup` makes: immutable releases are off.',
          'GitHub settings drifted from what `release-kit setup` makes: the repository has no secret `NPM_TOKEN`.',
        ],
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

  it.effect('names a dependency update that waits for a release in its notice, though the pull request check asks for no changeset', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const updated = yield* releasedPullRequest(
        {
          'package.json': '{ "dependencies": { "@acme/bolts": "3.2.0" }, "name": "@acme/widgets", "repository": "git+https://github.com/acme/widgets.git", "version": "1.0.0" }\n',
        },
        {
          'package.json': '{ "dependencies": { "@acme/bolts": "3.1.0" }, "name": "@acme/widgets", "repository": "git+https://github.com/acme/widgets.git", "version": "1.0.0" }\n',
        },
      );

      const checked = yield* checkIn(updated);
      const run = yield* runPlan(path.join(updated.root, 'release.config.ts'), JOB_ENV, updated);

      assert.strictEqual(messageOf(checked), '');
      assert.deepStrictEqual(run.report.notices, ['`@acme/widgets` of the Project `widgets` changed since widgets@1.0.0 with no pending changeset covering it (package.json): add a changeset naming it, or an empty one if the change should release nothing']);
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
      assert.deepStrictEqual(run.lines, [
        '{"approved":[],"awaitingApproval":[],"deploys":[],"drift":[],"filePublications":[],"fileReleases":[],"notices":[],"project":"widgets","rejected":[],"rejectedFiles":[],"releases":[],"signOffs":[],"siteDeploys":[],"siteReleases":[],"superseded":[],"waitingFiles":[]}',
      ]);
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

      assert.deepStrictEqual(failureTag(run.exit), Option.some('ReleaseConfigBroken'));
      assert.deepStrictEqual(run.lines, []);
      assert.deepStrictEqual(run.report.outputs, {});
      assert.lengthOf(run.errors, 1);
      assert.include(Inspectable.toStringUnknown(run.errors[0]), '`prerelease` is `beta`');
      assert.include(Inspectable.toStringUnknown(run.errors[0]), '\nFix: Correct ');
    });
  });

  it.effect('fails outside a job without a repository to compare the manifests with, naming the variable to set', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* repositoryWith(VALID_CONFIG);

      const run = yield* runPlan(path.join(root, 'release.config.ts'), {});

      assert.deepStrictEqual(failureTag(run.exit), Option.some('RepositoryUnknown'));
      assert.include(Inspectable.toStringUnknown(run.errors[0]), 'GITHUB_REPOSITORY');
      assert.include(Inspectable.toStringUnknown(run.errors[0]), '\nFix: ');
    });
  });

  it.effect('fails an npm target whose manifest names another repository', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* repositoryWith(VALID_CONFIG);

      const run = yield* runPlan(path.join(root, 'release.config.ts'), {
        GITHUB_REPOSITORY: 'acme/gadgets',
      });

      assert.deepStrictEqual(failureTag(run.exit), Option.some('RepositoryMismatch'));
      assert.include(Inspectable.toStringUnknown(run.errors[0]), 'release-kit releases from `acme/gadgets`');
    });
  });

  it.effect('refuses a changeset spanning two Projects of the shared `.changeset/`, printing the problem and the fix once', () => {
    return Effect.gen(function* () {
      const files = yield* twoProjects({
        '.changeset/wide-elks.md': "---\n'@acme/widgets': patch\n'@acme/gadgets': patch\n---\n\nBoth.\n",
      });

      const run = yield* runPlan(files.widgets, JOB_ENV);

      assert.deepStrictEqual(failureTag(run.exit), Option.some('PlanRefused'));
      assert.deepStrictEqual(run.lines, []);
      assert.lengthOf(run.errors, 1);
      assert.include(Inspectable.toStringUnknown(run.errors[0]), 'The changeset `wide-elks` names packages of two Projects');
      assert.include(Inspectable.toStringUnknown(run.errors[0]), '\nFix: ');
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

      assert.deepStrictEqual(failureTag(run.exit), Option.some('ChangesetsFailed'));
      assert.deepStrictEqual(run.lines, []);
      assert.lengthOf(run.errors, 1);
      assert.include(Inspectable.toStringUnknown(run.errors[0]), '`.changeset/config.json` is invalid');
      assert.include(Inspectable.toStringUnknown(run.errors[0]), '\nFix: Make `.changeset/config.json` a valid Changesets configuration');
    });
  });
});
