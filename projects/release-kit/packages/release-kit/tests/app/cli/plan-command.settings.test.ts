import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Effect, Exit, Option, Path, Struct } from 'effect';

import { GitHubRefused, GitHubRequestFailed, GitHubUnanswered } from '#src/shared/model/github-failures.ts';
import { JOB_ENV, repositoryWith, runPlan } from '#tests/helpers/plan-command-run.ts';
import { VALID_CONFIG } from '#tests/helpers/release-config-files.ts';

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('release-kit plan: GitHub settings', (it) => {
  it.effect('says in one notice which settings the workflow token cannot read, warning of none, still printing the plan', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* repositoryWith(VALID_CONFIG);

      const refused = Effect.fail(
        GitHubRequestFailed.make({
          fix: 'Grant the workflow token the permission.',
          message: 'GitHub answered 403: Resource not accessible by integration.',
          reason: GitHubRefused.make({
            status: 403,
          }),
        }),
      );

      const run = yield* runPlan(path.join(root, 'release.config.ts'), JOB_ENV, {
        overrides: {
          github: {
            environments: refused,
            immutableReleases: refused,
            secretNames: refused,
          },
        },
      });

      assert.strictEqual(run.exit._tag, 'Success');
      assert.deepStrictEqual(run.report.warnings, []);
      assert.deepStrictEqual(run.report.notices, [
        unindent`
          release-kit left out of its settings check what this token may not read; \`release-kit status\` with a maintainer's token checks it:
          - the environments \`widgets/next\`, \`widgets/prod\`, \`widgets/staging\` and stale pull request lane instances, since release-kit could not read the repository's environments: GitHub answered 403: Resource not accessible by integration.
          - immutable releases, since release-kit could not read whether they are on: GitHub answered 403: Resource not accessible by integration.
          - the secret \`NPM_TOKEN\`, since release-kit could not read the repository's secrets: GitHub answered 403: Resource not accessible by integration.`,
      ]);
    });
  });

  it.effect('fails where a settings read got no answer from GitHub, since only a refusal leaves a setting unchecked', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* repositoryWith(VALID_CONFIG);

      const run = yield* runPlan(path.join(root, 'release.config.ts'), JOB_ENV, {
        overrides: {
          github: {
            environments: Effect.fail(
              GitHubRequestFailed.make({
                fix: 'Rerun the job once GitHub answers again.',
                message: 'GitHub answered 503, listing the environments; GitHub still did not answer after up to 4 tries.',
                reason: GitHubUnanswered.make({}),
              }),
            ),
          },
        },
      });

      assert.deepStrictEqual(Option.map(Exit.findErrorOption(run.exit), Struct.get('_tag')), Option.some('GitHubRequestFailed'));
    });
  });
});
