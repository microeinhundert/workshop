import type { Workspace } from '@microeinhundert/workspaces';
import { Array, Function, Option, Order, pipe, Record, String } from 'effect';

import type { Target } from '#src/features/config/model/release-config.ts';

/**
 * Workspaces in the order of their package names.
 */
const BY_NAME = Order.mapInput(String.Order, (workspace: Workspace) => {
  return workspace.name;
});

/**
 * Workspaces from the most deeply nested folder to the root (`.`, the shallowest).
 */
const DEEPEST_FIRST = Order.flip(
  Order.mapInput(Order.Number, (workspace: Workspace) => {
    if (workspace.folder !== '.') {
      return String.split(workspace.folder, '/').length;
    }

    return 0;
  }),
);

/**
 * The runtime edges of a workspace. A target declares any bundled development dependencies separately.
 */
const shippedNames = (workspace: Workspace): readonly string[] => {
  return [...Record.keys(workspace.manifest.dependencies ?? {}), ...Record.keys(workspace.manifest.peerDependencies ?? {})];
};

/**
 * The names reachable from those seen by following `next` from the frontier, the seen ones included.
 */
const reach = (next: (name: string) => readonly string[], seen: readonly string[], frontier: readonly string[]): readonly string[] => {
  const found = pipe(frontier, Array.flatMap(next), Array.dedupe, Array.difference(seen));

  if (!Array.isReadonlyArrayNonEmpty(found)) {
    return seen;
  }

  return reach(next, [...seen, ...found], found);
};

/**
 * The workspace of the given package name.
 */
const named = (workspaces: readonly Workspace[], name: string) => {
  return Array.findFirst(workspaces, (workspace) => {
    return workspace.name === name;
  });
};

/**
 * The repository's package names a workspace ships with; none for a name the repository does not have.
 */
const dependenciesIn = (workspaces: readonly Workspace[]) => {
  return (name: string) => {
    return Option.match(named(workspaces, name), {
      onNone: Function.constant([]),
      onSome: shippedNames,
    });
  };
};

/**
 * The package names of the workspaces that ship with a workspace.
 */
const dependentsIn = (workspaces: readonly Workspace[]) => {
  return (name: string) => {
    return Array.flatMap(workspaces, (workspace) => {
      if (!Array.contains(shippedNames(workspace), name)) {
        return [];
      }

      return [workspace.name];
    });
  };
};

/**
 * The workspaces whose changes reach a target's artifact, by package name: its own workspace and every workspace it
 * ships with, including bundled workspaces and their transitive dependencies. For an assembler with
 * `includeDependents` (a docs shell), also every workspace that depends
 * on it, transitively, and what those ship with. Only workspaces of the repository feed; none when the repository does
 * not have the target's workspace.
 */
export const feedingWorkspaces = (workspaces: readonly Workspace[], target: Pick<Target, 'bundles' | 'includeDependents' | 'workspace'>): readonly Workspace[] => {
  if (Option.isNone(named(workspaces, target.workspace))) {
    return [];
  }

  const start = [target.workspace];
  const assembled = target.includeDependents === true ? reach(dependentsIn(workspaces), start, start) : start;
  const inputs = Array.dedupe([...assembled, ...(target.bundles ?? [])]);
  const names = reach(dependenciesIn(workspaces), inputs, inputs);

  return pipe(
    workspaces,
    Array.filter((workspace) => {
      return Array.contains(names, workspace.name);
    }),
    Array.sort(BY_NAME),
  );
};

/**
 * Whether a file, relative to the repository root, lies in a workspace's folder (`.` holds every file).
 */
const holds = (file: string) => {
  return (workspace: Workspace) => {
    if (workspace.folder !== '.') {
      return pipe(file, String.startsWith(`${workspace.folder}/`));
    }

    return true;
  };
};

/**
 * The workspace a file belongs to, by its path relative to the repository root: the one whose folder holds it most
 * deeply, so that a nested workspace's files are its own; none for a file outside every workspace folder.
 */
export const owningWorkspace = (workspaces: readonly Workspace[], file: string): Option.Option<Workspace> => {
  return pipe(workspaces, Array.filter(holds(file)), Array.sort(DEEPEST_FIRST), Array.head);
};
