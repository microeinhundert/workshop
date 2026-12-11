import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { misnamedWorkspaces, misplacedWorkspaces, nestedWorkspaces, type WorkspaceScope } from '#src/features/structure/lib/workspace-locations.ts';
import { expectedNames } from '#src/features/structure/model/package-names.ts';
import { PROJECTS_LAYOUT, PROJECTS_NAMING } from '#tests/helpers/projects-layout.ts';

/**
 * A private workspace in a folder with a name, no dependency and no export.
 */
const workspace = (folder: string, name: string) => {
  return {
    dependencies: [],
    exports: [],
    folder,
    name,
    private: true,
  };
};

/**
 * The scope of a repository of the given projects.
 */
const scopeOf = (projects: readonly string[]): WorkspaceScope => {
  return {
    configFile: 'workspace-checks.config.ts',
    layout: PROJECTS_LAYOUT,
    naming: PROJECTS_NAMING,
    projects,
  };
};

/**
 * The subjects of findings.
 */
const subjects = (
  findings: readonly {
    readonly subject: string;
  }[],
) => {
  return Array.map(findings, ({ subject }) => {
    return subject;
  });
};

describe('workspace locations', () => {
  it('names a shared workspace after its folder and a project workspace after its project and folder', () => {
    assert.deepStrictEqual(expectedNames(PROJECTS_NAMING, PROJECTS_LAYOUT, 'packages/effect-kit'), ['@microeinhundert/effect-kit']);
    assert.deepStrictEqual(expectedNames(PROJECTS_NAMING, PROJECTS_LAYOUT, 'projects/atlas/apps/site'), ['@microeinhundert/atlas', '@microeinhundert/atlas-site']);
  });

  it('accepts workspaces that sit in the workspace folders under their names', () => {
    const workspaces = [workspace('apps/docs', '@microeinhundert/docs'), workspace('projects/atlas/apps/site', '@microeinhundert/atlas-site'), workspace('projects/atlas/packages/atlas', '@microeinhundert/atlas')];

    assert.deepStrictEqual([...misplacedWorkspaces(scopeOf(['atlas']), workspaces), ...nestedWorkspaces(workspaces), ...misnamedWorkspaces(scopeOf(['atlas']), workspaces)], []);
  });

  it('reports a workspace outside the workspace folders', () => {
    assert.deepStrictEqual(subjects(misplacedWorkspaces(scopeOf([]), [workspace('tools/release', '@microeinhundert/release')])), ['tools/release']);
  });

  it('reports a workspace inside another', () => {
    const workspaces = [workspace('packages/kit', '@microeinhundert/kit'), workspace('packages/kit/fixtures', '@microeinhundert/fixtures')];

    assert.deepStrictEqual(subjects(misplacedWorkspaces(scopeOf([]), workspaces)), ['packages/kit/fixtures']);
    assert.deepStrictEqual(subjects(nestedWorkspaces(workspaces)), ['packages/kit/fixtures']);
  });

  it('reports a name that does not follow the folder, saying which names would', () => {
    assert.deepStrictEqual(misnamedWorkspaces(scopeOf(['atlas']), [workspace('projects/atlas/packages/ui', '@other/ui')]), [
      {
        fix: "Name it @microeinhundert/atlas or @microeinhundert/atlas-ui, as the naming of workspace-checks.config.ts says; a shared package's name never starts with a project's name.",
        message: 'projects/atlas/packages/ui is named @other/ui.',
        subject: 'projects/atlas/packages/ui',
      },
    ]);
  });

  it("reports a shared package whose name starts with a project's", () => {
    const workspaces = [workspace('packages/atlas-ui', '@microeinhundert/atlas-ui'), workspace('packages/atlas', '@microeinhundert/atlas')];

    assert.deepStrictEqual(subjects(misnamedWorkspaces(scopeOf(['atlas']), workspaces)), ['packages/atlas-ui', 'packages/atlas']);
  });
});
