// @public-surface: part of workspace-checks's public surface, so a change here updates its docs in the same change.

import { Array, Effect } from 'effect';

import type { CheckContext, Finding } from '#src/features/check/model/check.ts';
import { checkConstructor } from '#src/features/config/model/check-constructor.ts';
import { NoOptionsSchema } from '#src/features/config/model/no-options.ts';
import { entryModuleViolations } from '#src/features/structure/lib/entry-modules.ts';
import { dependencyViolations } from '#src/features/structure/lib/workspace-dependencies.ts';
import { misnamedWorkspaces, misplacedWorkspaces, nestedWorkspaces, type WorkspaceScope } from '#src/features/structure/lib/workspace-locations.ts';
import { configReference } from '#src/features/structure/model/config-reference.ts';
import { namingOf } from '#src/features/structure/model/package-names.ts';
import { checkedWorkspace } from '#src/shared/lib/checked-workspace.ts';
import type { CheckedWorkspace } from '#src/shared/model/workspace.ts';

/**
 * The workspace scope of a run's context: its layout, its naming rule (none when the
 * configuration gives none), its projects and the configuration file a fix names.
 */
const workspaceScope = (context: CheckContext): WorkspaceScope => {
  return {
    configFile: configReference(context),
    layout: context.description.layout,
    naming: namingOf(context.description.naming),
    projects: context.projects,
  };
};

/**
 * The constructor of a Check with no options that reads the workspaces of a
 * run's context, as the workspace checks read them, and its workspace scope.
 */
const workspaceConstructor = <const Name extends string>(name: Name, findings: (scope: WorkspaceScope, workspaces: readonly CheckedWorkspace[]) => readonly Finding[]) => {
  return checkConstructor({
    make: (_options, entry) => {
      return {
        id: entry.id,
        run: (context) => {
          return Effect.succeed(findings(workspaceScope(context), Array.map(context.workspaces, checkedWorkspace)));
        },
      };
    },
    name,
    options: NoOptionsSchema,
  });
};

/**
 * `location`: every workspace outside the places the layout gives workspaces, naming the folder and the places.
 */
export const LOCATION_CONSTRUCTOR = workspaceConstructor('location', misplacedWorkspaces);

/**
 * `nesting`: every workspace inside another, which the task runner does not support.
 */
export const NESTING_CONSTRUCTOR = workspaceConstructor('nesting', (_scope, workspaces) => {
  return nestedWorkspaces(workspaces);
});

/**
 * `name`: every shared workspace whose name lacks the scope or is one a project's package takes, and every project's
 * workspace whose name follows neither the project's main package nor the configured shape.
 */
export const NAME_CONSTRUCTOR = workspaceConstructor('name', misnamedWorkspaces);

/**
 * `dependency`: every shared workspace that depends on a project's private package, naming the dependency fields that
 * list it; a project's published package is open to it, as any npm package is.
 */
export const DEPENDENCY_CONSTRUCTOR = workspaceConstructor('dependency', (scope, workspaces) => {
  return dependencyViolations(scope.layout, workspaces);
});

/**
 * `entry-module`: every target of a workspace's `exports` whose module is not named after its export.
 */
export const ENTRY_MODULE_CONSTRUCTOR = workspaceConstructor('entry-module', entryModuleViolations);
