import { type Workspace, workspacesAt, workspacesMatching } from '@microeinhundert/workspaces';
import { Array, Effect, Function, Option, pipe, String } from 'effect';

/**
 * One of the checkout's own workspace packages: its name and the folder that holds it.
 */
export type WorkspacePackage = Pick<Workspace, 'directory' | 'name'>;

/**
 * Which workspace packages the check reads.
 */
export interface WorkspaceSelection {
  /**
   * The glob, relative to the checkout, of their manifests; when absent, the manifests of the folders the root
   * manifest's `workspaces` globs name. A folder that does not exist matches nothing.
   */
  readonly manifests: Option.Option<string>;
  /**
   * The prefix their names start with, such as `@acme/`; every workspace package when absent.
   */
  readonly scope: Option.Option<string>;
}

/**
 * Whether a package name is in the selection's scope.
 */
const inScope = (scope: Option.Option<string>, name: string) => {
  return Option.match(scope, {
    onNone: Function.constTrue,
    onSome: (prefix) => {
      return pipe(name, String.startsWith(prefix));
    },
  });
};

/**
 * The workspaces of the checkout at `root`: those the configured manifest glob matches, or those the root manifest's
 * globs name (`@microeinhundert/workspaces`).
 */
const selectedWorkspaces = (root: string, manifests: Option.Option<string>) => {
  return Option.match(manifests, {
    onNone: () => {
      return workspacesAt(root);
    },
    onSome: (glob) => {
      return workspacesMatching(root, {
        exclude: [],
        include: [glob],
      });
    },
  });
};

/**
 * The checkout's own workspace packages in the selection, read from the manifests of its workspaces below `root`.
 */
export const workspacePackages = Effect.fn('workspacePackages')(function* (root: string, { manifests, scope }: WorkspaceSelection) {
  const workspaces = yield* selectedWorkspaces(root, manifests);

  return Array.filter(workspaces, ({ name }) => {
    return inScope(scope, name);
  });
});
