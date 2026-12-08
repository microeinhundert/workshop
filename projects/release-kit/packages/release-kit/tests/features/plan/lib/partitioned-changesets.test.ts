import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { loadReleaseConfig } from '#src/features/config/lib/config-loading.ts';
import { partitionedChangesets } from '#src/features/plan/lib/partitioned-changesets.ts';
import type { PendingChangeset } from '#src/shared/model/changeset.ts';
import { inJob, MAJOR_WIDGETS, projectConfig, twoProjects, WIDGETS_CONFIG } from '#tests/helpers/two-projects.ts';

/**
 * The changesets of the Project configured in the given file, as the plan partitions them.
 */
const changesetsOf = Effect.fn('changesetsOf')(function* (file: string) {
  const loaded = yield* loadReleaseConfig(file);

  return yield* inJob(partitionedChangesets(loaded));
});

/**
 * The ids of the given changesets.
 */
const idsOf = (changesets: readonly PendingChangeset[]) => {
  return Array.map(changesets, (changeset) => {
    return changeset.id;
  });
};

layer(NodeServices.layer)('Partitioned changesets', (it) => {
  it.effect("takes only a Project's own changesets and every empty one from the shared `.changeset/`", () => {
    return Effect.gen(function* () {
      const files = yield* twoProjects();

      const widgets = yield* changesetsOf(files.widgets);
      const gadgets = yield* changesetsOf(files.gadgets);

      assert.deepStrictEqual(
        [idsOf(widgets.changesets), idsOf(gadgets.changesets)],
        [
          ['brave-cats', 'quiet-owls'],
          ['calm-dogs', 'quiet-owls'],
        ],
      );
      assert.strictEqual(widgets.root, files.root);
    });
  });

  it.effect('refuses a changeset spanning two Projects, naming it', () => {
    return Effect.gen(function* () {
      const files = yield* twoProjects({
        '.changeset/wide-elks.md': "---\n'@acme/widgets': patch\n'@acme/gadgets': patch\n---\n\nBoth.\n",
      });

      const failure = yield* changesetsOf(files.widgets).pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'PlanRefused');
      assert.include(failure.message, 'The changeset `wide-elks` names packages of two Projects');
    });
  });

  it.effect('refuses a duplicate Project name across the repository, naming both files', () => {
    return Effect.gen(function* () {
      const files = yield* twoProjects({}, [WIDGETS_CONFIG, projectConfig('widgets', '@acme/gadgets')]);

      const failure = yield* changesetsOf(files.gadgets).pipe(Effect.flip);

      assert.include(failure.message, 'Two Projects are named `widgets`, in packages/gadgets/release.config.ts and packages/widgets/release.config.ts');
    });
  });

  it.effect('refuses a dependent bump across Projects, naming the package and its Project', () => {
    return Effect.gen(function* () {
      const files = yield* twoProjects({
        '.changeset/brave-cats.md': MAJOR_WIDGETS,
      });

      const failure = yield* changesetsOf(files.widgets).pipe(Effect.flip);

      assert.include(failure.message, 'Versioning `widgets` bumps `@acme/gadgets`, a dependent of its packages that the Project `gadgets` ships');
    });
  });
});
