import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Option } from 'effect';

import { loadReleaseConfig } from '#src/features/config/lib/config-loading.ts';
import { partitionedChangesets } from '#src/features/plan/lib/partitioned-changesets.ts';
import type { PendingChangeset } from '#src/shared/model/changeset.ts';
import { GADGETS_CONFIG, WIDGETS_CONFIG, WIDGETS_TRAIN_CONFIG } from '#tests/helpers/release-scenario.ts';
import { inJob, MAJOR_WIDGETS, projectConfig, twoProjects } from '#tests/helpers/two-projects.ts';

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

  it.effect.each([
    {
      follows: ['@acme/gadgets'],
      problem: '`@acme/widgets` follows `@acme/gadgets`, which does not feed it: make `@acme/widgets` ship with `@acme/gadgets` (a `dependencies` entry), or remove it from `follows`',
      title: 'another Project target that does not feed it',
    },
    {
      follows: ['@acme/tools'],
      problem: "`@acme/widgets` follows `@acme/tools`, which no other Project's targets ship",
      title: "a package no other Project's targets ship",
    },
    {
      follows: ['@acme/widgets'],
      problem: '`@acme/widgets` follows `@acme/widgets`, a target of its own Project `widgets`',
      title: "its own Project's target",
    },
  ])('refuses a `follows` entry naming $title', ({ follows, problem }) => {
    return Effect.gen(function* () {
      const files = yield* twoProjects({}, [
        {
          ...WIDGETS_CONFIG,
          targets: [
            {
              follows,
              kind: 'npm',
              workspace: '@acme/widgets',
            },
          ],
        },
        GADGETS_CONFIG,
      ]);

      const failure = yield* changesetsOf(files.widgets).pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'PlanRefused');
      assert.include(failure.message, problem);
    });
  });

  it.effect('refuses a duplicate Project name across the repository, naming both files', () => {
    return Effect.gen(function* () {
      const files = yield* twoProjects({}, [WIDGETS_CONFIG, projectConfig('widgets', '@acme/gadgets')]);

      const failure = yield* changesetsOf(files.gadgets).pipe(Effect.flip);

      assert.include(failure.message, 'Two Projects are named `widgets`, in packages/gadgets/release.config.ts and packages/widgets/release.config.ts');
    });
  });

  it.effect("refuses Changesets' own `.changeset/pre.json`, naming the configuration field to use", () => {
    return Effect.gen(function* () {
      const files = yield* twoProjects({
        '.changeset/pre.json': {
          changesets: [],
          initialVersions: {},
          mode: 'pre',
          tag: 'beta',
        },
      });

      const failure = yield* changesetsOf(files.gadgets).pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'PlanRefused');
      assert.include(failure.message, "start the train with `prerelease: 'beta'` in the `release.config.ts` of the Project it is for");
    });
  });

  it.effect("leaves out in a train the changesets the train already consumed under `.changeset/pre/`, and versions at the train's tag", () => {
    return Effect.gen(function* () {
      const files = yield* twoProjects(
        {
          '.changeset/brave-cats.md': '---\n---\n\nNothing either.\n',
          '.changeset/pre/old-cats.md': "---\n'@acme/widgets': minor\n---\n\nWidgets spun.\n",
        },
        [WIDGETS_TRAIN_CONFIG, GADGETS_CONFIG],
      );

      const widgets = yield* changesetsOf(files.widgets);

      assert.deepStrictEqual(idsOf(widgets.changesets), ['brave-cats', 'quiet-owls']);
      assert.deepStrictEqual(widgets.prerelease, Option.some('next'));
    });
  });

  it.effect('refuses a train whose prerelease takes a dependent of another Project out of its range, naming the train', () => {
    return Effect.gen(function* () {
      const files = yield* twoProjects({}, [WIDGETS_TRAIN_CONFIG, GADGETS_CONFIG]);

      const failure = yield* changesetsOf(files.widgets).pipe(Effect.flip);

      assert.include(failure.message, 'Versioning `widgets` in its `next` prerelease train bumps `@acme/gadgets`, a dependent of its packages that the Project `gadgets` ships');
      assert.include(failure.message, 'end the train');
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
