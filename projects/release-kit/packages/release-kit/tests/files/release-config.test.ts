import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Function, Option } from 'effect';

import { PUSH_TO_MAIN, repositoryJobPlan } from '#tests/helpers/repository-plan.ts';

/**
 * release-kit's own release configuration, relative to the repository root.
 */
const CONFIG = 'projects/release-kit/packages/release-kit/release.config.ts';

/**
 * release-kit's manifest, which names the repository it is published from.
 */
const MANIFEST = 'projects/release-kit/packages/release-kit/package.json';

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})("release-kit's own release configuration", (it) => {
  it.effect('plans 0.1.0 into the prod lane under `latest` on a push to main, over the repository as it is laid out with its shared `.changeset/` pending', () => {
    return Effect.gen(function* () {
      const run = yield* repositoryJobPlan({
        config: CONFIG,
        env: PUSH_TO_MAIN,
        manifest: MANIFEST,
      });

      assert.strictEqual(run.exit._tag, 'Success');
      assert.strictEqual(run.report.outputs.publish, '[{"lane":"prod","target":"@microeinhundert/release-kit"}]');

      const releases = Option.match(run.plan, {
        onNone: Function.constant([]),
        onSome: (plan) => {
          return Array.map(plan.releases, (release) => {
            return [release.workspace, release.version, release.lane, release.distTag, release.tag];
          });
        },
      });

      assert.deepStrictEqual(releases, [['@microeinhundert/release-kit', '0.1.0', 'prod', 'latest', 'release-kit@0.1.0']]);
    });
  });
});
