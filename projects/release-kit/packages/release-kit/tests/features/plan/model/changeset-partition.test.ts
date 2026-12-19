import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { bumpProblems, outsideNotices, partitionProblems, planPartitionProblems, projectChangesets, type ProjectVersioning, type ProjectWorkspaces } from '#src/features/plan/model/changeset-partition.ts';
import type { PendingChangeset, VersionBump } from '#src/shared/model/changeset.ts';
import { patchOf } from '#tests/helpers/pending-changeset.ts';

/**
 * The widgets Project: an npm package and its docs site.
 */
const WIDGETS: ProjectWorkspaces = {
  file: 'packages/widgets/release.config.ts',
  name: 'widgets',
  workspaces: ['@acme/widgets', '@acme/widgets-site'],
};

/**
 * The widgets Project versioned outside a prerelease train.
 */
const STABLE_WIDGETS: ProjectVersioning = {
  prerelease: Option.none(),
  project: WIDGETS,
};

/**
 * The gadgets Project, sharing `.changeset/` with widgets.
 */
const GADGETS: ProjectWorkspaces = {
  file: 'packages/gadgets/release.config.ts',
  name: 'gadgets',
  workspaces: ['@acme/gadgets'],
};

/**
 * An empty changeset, written with `changeset add --empty`.
 */
const EMPTY = patchOf('quiet-owls', []);

/**
 * A bump of the named package from 1.0.0 to 1.0.1.
 */
const bumpOf = (name: string): VersionBump => {
  return {
    name,
    newVersion: '1.0.1',
    oldVersion: '1.0.0',
    type: 'patch',
  };
};

/**
 * A row of the partition's problem table: the Projects and pending changesets, and the one problem found.
 */
interface ProblemRow {
  readonly changesets: readonly PendingChangeset[];
  readonly problem: string;
  readonly projects: readonly ProjectWorkspaces[];
  readonly title: string;
}

describe('Changeset partition', () => {
  it('finds no problem when every changeset lies in one Project', () => {
    const changesets = [patchOf('brave-cats', ['@acme/widgets', '@acme/widgets-site']), patchOf('calm-dogs', ['@acme/gadgets']), EMPTY];

    assert.deepStrictEqual(partitionProblems([WIDGETS, GADGETS], changesets), []);
  });

  it.each<ProblemRow>([
    {
      changesets: [patchOf('brave-cats', ['@acme/widgets', '@acme/gadgets'])],
      problem: 'The changeset `brave-cats` names packages of two Projects, `widgets` (`@acme/widgets`) and `gadgets` (`@acme/gadgets`): split it into one changeset per Project',
      projects: [WIDGETS, GADGETS],
      title: 'a changeset spanning two Projects',
    },
    {
      changesets: [patchOf('brave-cats', ['@acme/widgets', '@acme/gadgets', '@acme/sprockets'])],
      problem: 'The changeset `brave-cats` names packages of 3 Projects, `widgets` (`@acme/widgets`), `gadgets` (`@acme/gadgets`) and `sprockets` (`@acme/sprockets`): split it into one changeset per Project',
      projects: [
        WIDGETS,
        GADGETS,
        {
          file: 'packages/sprockets/release.config.ts',
          name: 'sprockets',
          workspaces: ['@acme/sprockets'],
        },
      ],
      title: 'a changeset spanning three Projects',
    },
    {
      changesets: [patchOf('brave-cats', ['@acme/widgets', '@acme/sprockets'])],
      problem: "The changeset `brave-cats` names `@acme/sprockets`, which no Project's targets ship: add a target for it to a Project or remove it from the changeset",
      projects: [WIDGETS, GADGETS],
      title: "a changeset naming a package outside every Project's targets",
    },
    {
      changesets: [],
      problem: 'The workspace `@acme/widgets` is a target of two Projects, `widgets` (packages/widgets/release.config.ts) and `gadgets` (packages/gadgets/release.config.ts): ship it from one Project only',
      projects: [
        WIDGETS,
        {
          ...GADGETS,
          workspaces: ['@acme/gadgets', '@acme/widgets'],
        },
      ],
      title: 'a workspace in two Projects',
    },
    {
      changesets: [],
      problem: 'Two Projects are named `widgets`, in packages/widgets/release.config.ts and packages/gadgets/release.config.ts: give each Project its own `name`',
      projects: [
        WIDGETS,
        {
          ...GADGETS,
          name: 'widgets',
        },
      ],
      title: 'a duplicate Project name',
    },
  ])('fails on $title, naming it', ({ changesets, problem, projects }) => {
    assert.deepStrictEqual(partitionProblems(projects, changesets), [problem]);
  });

  it("leaves a package outside every Project's targets out of the plan's problems, noticing it instead", () => {
    const changesets = [patchOf('brave-cats', ['@acme/sprockets'])];

    assert.deepStrictEqual(
      [planPartitionProblems([WIDGETS, GADGETS], changesets), outsideNotices([WIDGETS, GADGETS], changesets)],
      [[], ["The changeset `brave-cats` names `@acme/sprockets`, which no Project's targets ship: release-kit leaves it pending and versions none of it; add a target for it to a Project or remove it from the changeset"]],
    );
  });

  it("takes a Project's own changesets and every empty one, leaving the other Projects' out", () => {
    const changesets = [patchOf('brave-cats', ['@acme/widgets']), patchOf('calm-dogs', ['@acme/gadgets']), EMPTY, patchOf('dry-eels', ['@acme/widgets-site'])];

    const own = projectChangesets(WIDGETS, changesets);

    assert.deepStrictEqual(
      Array.map(own, (changeset) => {
        return changeset.id;
      }),
      ['brave-cats', 'quiet-owls', 'dry-eels'],
    );
  });

  it('finds no problem when versioning a Project bumps only its own packages', () => {
    assert.deepStrictEqual(bumpProblems([WIDGETS, GADGETS], STABLE_WIDGETS, [bumpOf('@acme/widgets'), bumpOf('@acme/widgets-site')]), []);
  });

  it.each([
    {
      bump: '@acme/gadgets',
      problem: 'Versioning `widgets` bumps `@acme/gadgets`, a dependent of its packages that the Project `gadgets` ships: ship dependent workspaces from one Project, or depend on a range the new versions stay within',
      title: "another Project's package",
    },
    {
      bump: '@acme/sprockets',
      problem: 'Versioning `widgets` bumps `@acme/sprockets`, a dependent of its packages that no Project ships: ship dependent workspaces from one Project, or depend on a range the new versions stay within',
      title: 'a package no Project ships',
    },
  ])('fails on a dependent bump of $title, naming it', ({ bump, problem }) => {
    assert.deepStrictEqual(bumpProblems([WIDGETS, GADGETS], STABLE_WIDGETS, [bumpOf('@acme/widgets'), bumpOf(bump)]), [problem]);
  });

  it("fails on a dependent bump of another Project's package a prerelease train makes, naming the train and how to end it", () => {
    assert.deepStrictEqual(
      bumpProblems(
        [WIDGETS, GADGETS],
        {
          prerelease: Option.some('next'),
          project: WIDGETS,
        },
        [bumpOf('@acme/widgets'), bumpOf('@acme/gadgets')],
      ),
      [
        'Versioning `widgets` in its `next` prerelease train bumps `@acme/gadgets`, a dependent of its packages that the Project `gadgets` ships: a prerelease leaves every `^` range, which would take the dependent into the train too; end the train (remove `prerelease`) or ship the dependent from this Project',
      ],
    );
  });
});
