import { assert, describe, it } from '@effect/vitest';
import type { Workspace } from '@microeinhundert/workspaces';
import { Array, Option } from 'effect';

import { type CheckedTarget, uncoveredNotice, uncoveredProblem, uncoveredTargets } from '#src/features/check/model/feeding-coverage.ts';
import type { PendingChangeset } from '#src/shared/model/changeset.ts';

/**
 * A workspace of the given name in the given folder.
 */
const workspaceOf = (name: string, folder: string): Workspace => {
  return {
    directory: folder,
    folder,
    manifest: {
      name,
      version: '1.0.0',
    },
    name,
  };
};

/**
 * The core workspace, which widgets ships with.
 */
const CORE = workspaceOf('@acme/core', 'packages/core');

/**
 * The widgets workspace.
 */
const WIDGETS = workspaceOf('@acme/widgets', 'packages/widgets');

/**
 * The docs site's workspace.
 */
const DOCS = workspaceOf('@acme/docs', 'apps/docs');

/**
 * The repository's workspaces.
 */
const WORKSPACES = [CORE, DOCS, WIDGETS];

/**
 * The widgets npm target of the widgets Project, fed by core and itself, its tests ignored.
 */
const WIDGETS_TARGET: CheckedTarget = {
  feeding: [CORE, WIDGETS],
  follows: [],
  ignore: ['tests/**', '**/*.test.ts'],
  project: 'widgets',
  workspace: '@acme/widgets',
};

/**
 * The docs Pages target of the docs Project, which follows widgets.
 */
const DOCS_TARGET: CheckedTarget = {
  feeding: [DOCS],
  follows: ['@acme/widgets'],
  ignore: [],
  project: 'docs',
  workspace: '@acme/docs',
};

/**
 * A changeset of the given id that bumps each named package by a patch.
 */
const patchOf = (id: string, names: readonly string[]): PendingChangeset => {
  return {
    id,
    releases: Array.map(names, (name) => {
      return {
        name,
        type: 'patch',
      };
    }),
    summary: `Change ${id}.`,
  };
};

/**
 * A row of the table: changed files and pending changesets in, the uncovered targets by package name out.
 */
interface CoverageRow {
  readonly changed: readonly string[];
  readonly pending: readonly PendingChangeset[];
  readonly releasingNothing: readonly string[];
  readonly title: string;
  readonly uncovered: readonly string[];
}

describe('Feeding coverage', () => {
  it.each<CoverageRow>([
    {
      changed: ['packages/widgets/src/index.ts'],
      pending: [],
      releasingNothing: [],
      title: "a change to a target's own workspace without a changeset",
      uncovered: ['@acme/widgets'],
    },
    {
      changed: ['packages/core/src/index.ts'],
      pending: [],
      releasingNothing: [],
      title: 'a change to a dependency it ships with',
      uncovered: ['@acme/widgets'],
    },
    {
      changed: ['packages/widgets/src/index.ts'],
      pending: [patchOf('brave-cats', ['@acme/widgets'])],
      releasingNothing: [],
      title: 'a changeset naming the target covers it',
      uncovered: [],
    },
    {
      changed: ['packages/core/src/index.ts'],
      pending: [patchOf('calm-dogs', ['@acme/core'])],
      releasingNothing: [],
      title: 'a changeset naming only the changed dependency does not',
      uncovered: ['@acme/widgets'],
    },
    {
      changed: ['packages/widgets/src/index.ts', 'apps/docs/index.md'],
      pending: [patchOf('quiet-owls', [])],
      releasingNothing: ['.changeset/quiet-owls.md', 'packages/widgets/src/index.ts'],
      title: 'the files an empty changeset was added with cover the targets they feed, and no other',
      uncovered: ['@acme/docs'],
    },
    {
      changed: ['packages/widgets/src/index.ts'],
      pending: [patchOf('quiet-owls', [])],
      releasingNothing: [],
      title: 'an empty changeset added with no change covers nothing',
      uncovered: ['@acme/widgets'],
    },
    {
      changed: ['packages/widgets/tests/index.test.ts', 'packages/core/src/index.test.ts'],
      pending: [],
      releasingNothing: [],
      title: "files the target's `ignore` globs match, relative to their workspace folder",
      uncovered: [],
    },
    {
      changed: ['README.md', 'packages/other/index.ts'],
      pending: [],
      releasingNothing: [],
      title: 'files outside every feeding workspace',
      uncovered: [],
    },
    {
      changed: ['packages/widgets/src/index.ts', 'apps/docs/index.md'],
      pending: [patchOf('brave-cats', ['@acme/widgets'])],
      releasingNothing: [],
      title: 'a changeset on a followed target covers its followers',
      uncovered: [],
    },
    {
      changed: ['apps/docs/index.md'],
      pending: [],
      releasingNothing: [],
      title: 'a follower changed on its own needs its own changeset',
      uncovered: ['@acme/docs'],
    },
  ])('$title', ({ changed, pending, releasingNothing, uncovered }) => {
    const found = uncoveredTargets([DOCS_TARGET, WIDGETS_TARGET], {
      changed,
      pending,
      releasingNothing,
      workspaces: WORKSPACES,
    });

    assert.deepStrictEqual(
      Array.map(found, (target) => {
        return target.workspace;
      }),
      uncovered,
    );
  });

  it('names the target, its Project and the changed files, the first five of them', () => {
    const changed = Array.makeBy(7, (index) => {
      return `packages/widgets/src/file-${index}.ts`;
    });

    const found = Option.getOrThrow(
      Array.head(
        uncoveredTargets([WIDGETS_TARGET], {
          changed,
          pending: [],
          releasingNothing: [],
          workspaces: WORKSPACES,
        }),
      ),
    );

    assert.strictEqual(
      uncoveredProblem(found),
      '`@acme/widgets` of the Project `widgets` changed with no changeset covering it (packages/widgets/src/file-0.ts, packages/widgets/src/file-1.ts, packages/widgets/src/file-2.ts, packages/widgets/src/file-3.ts, packages/widgets/src/file-4.ts and 2 more): add a changeset naming `@acme/widgets` (`npx changeset`), or an empty one (`npx changeset add --empty`) when the change should release nothing',
    );
    assert.strictEqual(
      uncoveredNotice(found, 'widgets@1.0.0'),
      '`@acme/widgets` of the Project `widgets` changed since widgets@1.0.0 with no pending changeset covering it (packages/widgets/src/file-0.ts, packages/widgets/src/file-1.ts, packages/widgets/src/file-2.ts, packages/widgets/src/file-3.ts, packages/widgets/src/file-4.ts and 2 more): add a changeset naming it, or an empty one if the change should release nothing',
    );
  });
});
