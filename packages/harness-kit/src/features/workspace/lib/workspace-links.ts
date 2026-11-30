import { Array, Effect, FileSystem, Option, Path } from 'effect';

import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { policyConstructor, type PolicyRule } from '#src/features/config/model/policy-constructor.ts';
import { projectPackageManager } from '#src/features/package-manager/lib/project-package-manager.ts';
import type { ProjectPackageManager } from '#src/features/package-manager/model/package-manager-layout.ts';
import { sessionStartRule } from '#src/features/session/lib/session-start-check.ts';
import { SESSION_START_TIMEOUT, sessionStartTimeout } from '#src/features/session/model/session-start-deadline.ts';
import { resolvedPackageDirectory } from '#src/features/workspace/api/package-resolution.ts';
import { type WorkspacePackage, workspacePackages } from '#src/features/workspace/api/workspace-packages.ts';
import { misresolvedContext, type MisresolvedPackage, uncheckedContext, type WorkspaceLinksOptions, WorkspaceLinksOptionsSchema, type WorkspaceLinksSettings, workspaceLinksSettings } from '#src/features/workspace/model/workspace-links.ts';

/**
 * How the check resolves the checkout's packages: in the package manager's module folders (pnpm links a workspace
 * package into `node_modules/.pnpm/node_modules`), and whether a package that resolves nowhere is fine, as it is where
 * the manager links a workspace package only into its dependents and the checkout has its own `node_modules`.
 */
interface Resolution {
  readonly moduleFolders: readonly string[];
  readonly unlinkedFine: boolean;
}

/**
 * The package as misresolved when Node, importing it from the checkout at `root`, finds a folder other than its own,
 * or none where that is not fine.
 */
const misresolution = Effect.fnUntraced(function* (root: string, resolution: Resolution, { directory, name }: WorkspacePackage) {
  const fileSystem = yield* FileSystem.FileSystem;
  const own = yield* fileSystem.realPath(directory);
  const resolved = yield* resolvedPackageDirectory(root, name, resolution.moduleFolders);

  if (Option.contains(resolved, own) || (Option.isNone(resolved) && resolution.unlinkedFine)) {
    return Option.none<MisresolvedPackage>();
  }

  return Option.some<MisresolvedPackage>({
    name,
    resolved,
  });
});

/**
 * Where the checkout's `node_modules` really is when it is another folder's, as a symbolic link to another checkout
 * makes it; none when it is the checkout's own or there is none.
 */
const foreignModules = Effect.fnUntraced(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const modules = path.join(root, 'node_modules');
  const exists = yield* fileSystem.exists(modules);

  if (!exists) {
    return Option.none<string>();
  }

  const target = yield* fileSystem.realPath(modules);
  const realRoot = yield* fileSystem.realPath(root);

  return Option.liftPredicate(target, (real) => {
    return real !== path.join(realRoot, 'node_modules');
  });
});

/**
 * How the check resolves the packages of the checkout at `root` under the package manager: in its module folders, an
 * unlinked package being fine where the manager links a workspace only into its dependents and the checkout has a
 * `node_modules` of its own (none foreign).
 */
const resolutionIn = Effect.fnUntraced(function* (root: string, manager: ProjectPackageManager, modules: Option.Option<string>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const installed = yield* fileSystem.exists(path.join(root, 'node_modules'));

  const resolution: Resolution = {
    moduleFolders: manager.moduleFolders,
    unlinkedFine: !manager.linksEveryWorkspace && installed && Option.isNone(modules),
  };

  return resolution;
});

/**
 * The contexts for the checkout at `root`: the warning when its `node_modules` is another checkout's or one of its
 * workspace packages resolves elsewhere or not at all under the project's package manager's layout, naming the install
 * command of the settings or that manager's; none when it loads all of its own.
 */
export const workspaceLinkContexts = Effect.fn('workspaceLinkContexts')(function* (root: string, settings: WorkspaceLinksSettings) {
  const manager = yield* projectPackageManager(root);
  const modules = yield* foreignModules(root);
  const resolution = yield* resolutionIn(root, manager, modules);
  const packages = yield* workspacePackages(root, settings);

  const resolutions = yield* Effect.forEach(
    packages,
    (workspace) => {
      return misresolution(root, resolution, workspace);
    },
    {
      concurrency: 1,
    },
  );

  const context = misresolvedContext(
    root,
    {
      foreignModules: modules,
      misresolved: Array.getSomes(resolutions),
    },
    Option.getOrElse(settings.installCommand, () => {
      return manager.install;
    }),
  );

  return Option.toArray(context);
});

/**
 * The contexts for the checkout at `root`, with a manifest that is not JSON with a name reported as the reason the check
 * could not finish.
 */
const checkedContexts = (settings: WorkspaceLinksSettings) => {
  const unchecked = uncheckedContext(settings.installCommand);

  return (root: string) => {
    return workspaceLinkContexts(root, settings).pipe(
      Effect.catchTag('SchemaError', (cause) => {
        return Effect.succeed([unchecked(root, `a workspace manifest is not JSON with a name: ${cause.message}`)]);
      }),
    );
  };
};

/**
 * The workspace-links Policy's rule for the given options: at a session start, checks that the checkout the session
 * works in loads its own workspace packages.
 */
const workspaceLinksRule = (options: WorkspaceLinksOptions): PolicyRule => {
  const settings = workspaceLinksSettings(options);

  return {
    events: ['SessionStart'],
    run: sessionStartRule(
      {
        check: checkedContexts(settings),
        unchecked: uncheckedContext(settings.installCommand),
      },
      settings.deadline,
    ),
  };
};

/**
 * The constructor `workspace-links`: `{ "use": "workspace-links", "id": "workspace-links", "options": { "scope":
 * "@acme/" } }` warns at a session start when the checkout the session works in (the payload's `cwd`) would load
 * another checkout's packages: its `node_modules` is a link into another folder, or one of its workspace packages
 * resolves, as Node finds it, to a folder other than its own or to none, as in a git worktree without its own
 * `node_modules`. It tells the agent to run the install command there. A checkout that loads its own packages adds
 * nothing, and a check that cannot finish says why. It fails open, and no change of its options loosens a guardrail,
 * since it guards nothing.
 */
export const WORKSPACE_LINKS_CONSTRUCTOR = policyConstructor({
  failMode: 'open',
  loosenings: () => {
    return Array.empty<string>();
  },
  make: workspaceLinksRule,
  name: PolicyConstructorNameSchema.make('workspace-links'),
  options: WorkspaceLinksOptionsSchema,
  timeout: SESSION_START_TIMEOUT,
  timeoutOf: (options) => {
    return sessionStartTimeout(workspaceLinksSettings(options).deadline);
  },
});
