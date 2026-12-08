import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Path } from 'effect';

import { GitHubRequestFailed } from '#src/shared/model/github-failures.ts';
import { JOB_ENV, repositoryWith, runPlan } from '#tests/helpers/plan-command-run.ts';
import { VALID_CONFIG } from '#tests/helpers/release-config-files.ts';

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('release-kit plan: GitHub settings', (it) => {
  it.effect('warns of each setting the workflow token cannot read, still printing the plan', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* repositoryWith(VALID_CONFIG);

      const refused = Effect.fail(
        GitHubRequestFailed.make({
          fix: 'Grant the workflow token the permission.',
          message: 'GitHub answered 403: Resource not accessible by integration.',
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
      assert.deepStrictEqual(run.report.warnings, [
        "release-kit could not read the repository's environments: GitHub answered 403: Resource not accessible by integration.",
        'release-kit could not read whether immutable releases are on: GitHub answered 403: Resource not accessible by integration.',
        'release-kit could not read the secrets: GitHub answered 403: Resource not accessible by integration.',
      ]);
    });
  });
});
