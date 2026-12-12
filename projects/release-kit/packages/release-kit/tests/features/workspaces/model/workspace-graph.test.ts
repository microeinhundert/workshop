import { assert, describe, it } from '@effect/vitest';
import type { PackageManifest, Workspace } from '@microeinhundert/workspaces';
import { Array, Option } from 'effect';

import { feedingWorkspaces, owningWorkspace } from '#src/features/workspaces/model/workspace-graph.ts';

/**
 * A workspace of the given name in the given folder, with the given manifest fields beside its name and version.
 */
const workspaceOf = (name: string, folder: string, fields: Partial<PackageManifest> = {}): Workspace => {
  return {
    directory: folder,
    folder,
    manifest: {
      ...fields,
      name,
      version: '1.0.0',
    },
    name,
  };
};

/**
 * A repository's workspaces: widgets depends on core, which peer-depends on tokens; the docs shell is depended on by
 * the widgets docs, which depends on widgets; the tester, which depends on mocks, ships in nothing.
 */
const WORKSPACES: readonly Workspace[] = [
  workspaceOf('@acme/core', 'packages/core', {
    peerDependencies: {
      '@acme/tokens': '^1.0.0',
    },
  }),
  workspaceOf('@acme/docs', 'apps/docs'),
  workspaceOf('@acme/mocks', 'packages/mocks'),
  workspaceOf('@acme/tester', 'packages/tester', {
    dependencies: {
      '@acme/mocks': '*',
    },
  }),
  workspaceOf('@acme/tokens', 'packages/tokens'),
  workspaceOf('@acme/widgets', 'packages/widgets', {
    dependencies: {
      '@acme/core': '^1.0.0',
      effect: '4.2.0',
    },
  }),
  workspaceOf('@acme/widgets-docs', 'packages/widgets/docs', {
    dependencies: {
      '@acme/docs': '*',
      '@acme/widgets': '*',
    },
  }),
];

/**
 * The package names of the given workspaces.
 */
const namesOf = (workspaces: readonly Workspace[]) => {
  return Array.map(workspaces, (workspace) => {
    return workspace.name;
  });
};

/**
 * A row of the feeding table: the target and the workspaces that feed it.
 */
interface FeedingRow {
  readonly feeding: readonly string[];
  readonly target: {
    readonly bundles?: readonly string[];
    readonly includeDependents?: boolean;
    readonly workspace: string;
  };
  readonly title: string;
}

describe('Workspace graph', () => {
  it.each<FeedingRow>([
    {
      feeding: ['@acme/docs', '@acme/mocks', '@acme/tester'],
      target: {
        bundles: ['@acme/tester'],
        workspace: '@acme/docs',
      },
      title: 'a bundled workspace and its dependencies feed the target without pulling in dependents',
    },
    {
      feeding: ['@acme/tokens'],
      target: {
        workspace: '@acme/tokens',
      },
      title: 'a workspace without dependencies is fed by itself alone',
    },
    {
      feeding: ['@acme/core', '@acme/tokens', '@acme/widgets'],
      target: {
        workspace: '@acme/widgets',
      },
      title: 'dependencies and peer dependencies feed, transitively, and packages outside the repository never do',
    },
    {
      feeding: ['@acme/core', '@acme/docs', '@acme/tokens', '@acme/widgets', '@acme/widgets-docs'],
      target: {
        includeDependents: true,
        workspace: '@acme/docs',
      },
      title: 'an assembler with `includeDependents` is fed by its dependents and what they ship',
    },
    {
      feeding: ['@acme/docs'],
      target: {
        includeDependents: false,
        workspace: '@acme/docs',
      },
      title: 'dependents never feed without `includeDependents`',
    },
    {
      feeding: [],
      target: {
        workspace: '@acme/unknown',
      },
      title: 'a workspace the repository does not have is fed by nothing',
    },
  ])('$title', ({ feeding, target }) => {
    assert.deepStrictEqual(namesOf(feedingWorkspaces(WORKSPACES, target)), feeding);
  });

  it.each<{
    readonly file: string;
    readonly owner: Option.Option<string>;
  }>([
    {
      file: 'packages/widgets/src/index.ts',
      owner: Option.some('@acme/widgets'),
    },
    {
      file: 'packages/widgets/docs/guide.md',
      owner: Option.some('@acme/widgets-docs'),
    },
    {
      file: 'packages/widgetsmith/index.ts',
      owner: Option.none(),
    },
    {
      file: 'README.md',
      owner: Option.none(),
    },
  ])('the file $file belongs to the deepest workspace folder holding it', ({ file, owner }) => {
    assert.deepStrictEqual(
      Option.map(owningWorkspace(WORKSPACES, file), (workspace) => {
        return workspace.name;
      }),
      owner,
    );
  });

  it('the root workspace of a single-package repository holds every file', () => {
    const root = [workspaceOf('@acme/widgets', '.')];

    assert.deepStrictEqual(
      Option.map(owningWorkspace(root, 'src/index.ts'), (workspace) => {
        return workspace.folder;
      }),
      Option.some('.'),
    );
  });
});
