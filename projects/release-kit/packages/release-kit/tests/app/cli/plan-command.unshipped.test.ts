import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { JOB_ENV, runPlan } from '#tests/helpers/plan-command-run.ts';
import { twoProjects } from '#tests/helpers/two-projects.ts';

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('release-kit plan beside changesets of no Project', (it) => {
  it.effect('plans a Project while a changeset names a workspace no Project ships, noticing the changeset it leaves pending', () => {
    return Effect.gen(function* () {
      const files = yield* twoProjects({
        '.changeset/flat-widgets.md': "---\n'@acme/widgets': minor\n---\n\nWidgets fold flat.\n",
        '.changeset/quiet-gears.md': "---\n'@acme/sprockets': patch\n---\n\nSprockets turn quietly.\n",
        'packages/sprockets/package.json': {
          name: '@acme/sprockets',
          version: '1.0.0',
        },
      });

      const run = yield* runPlan(files.widgets, JOB_ENV);

      assert.strictEqual(run.exit._tag, 'Success');
      assert.lengthOf(run.lines, 1);
      assert.deepStrictEqual(run.report.notices, ["The changeset `quiet-gears` names `@acme/sprockets`, which no Project's targets ship: release-kit leaves it pending and versions none of it; add a target for it to a Project or remove it from the changeset"]);
    });
  });
});
