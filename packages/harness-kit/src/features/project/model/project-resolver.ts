import { Context, type Effect, type Option } from 'effect';

import type { Project } from '#src/features/project/model/project-catalog.ts';
import type { NotListed, ProjectUnresolved } from '#src/features/project/model/project-failures.ts';
import type { PolicyScope } from '#src/features/project/model/stacks.ts';

/**
 * What the kit knows about the repository a call works in:
 *
 * - `repositoryRoot(cwd)`: the git toplevel of `CLAUDE_PROJECT_DIR`, else of the payload's `cwd` (given), else of the
 *   process's working directory; that folder itself outside a repository or in one rooted at `$HOME`.
 * - `scopeRoot(cwd, scope)`: the root of a Policy's `stack` or `whenFile` for a call: the nearest folder from the
 *   session's folder up to the repository root that holds one of its markers; none when no folder does. Each scope is
 *   looked up once per session folder.
 * - `fileScopeRoot(cwd, file, scope)`: the root of a scope for a file a call touches (an absolute path): the nearest
 *   folder from the file's folder up to the repository root that holds one of its markers; none for a file outside the
 *   repository or when no folder does. Each scope is looked up once per file folder.
 * - `resolve(root)`: the project of the repository at a root, named by the configured identity and looked up in the
 *   configured source; fails with `NotListed` (with the stack detected at the root) for a repository the source does not
 *   list, and with `ProjectCatalogInvalid` or `ProjectSourceFailed` when the source cannot tell. Each root is resolved
 *   once per resolver, its failure included, so the Policies of one hook call share one lookup.
 */
export interface ProjectResolverApi {
  readonly fileScopeRoot: (cwd: Option.Option<string>, file: string, scope: PolicyScope) => Effect.Effect<Option.Option<string>>;
  readonly repositoryRoot: (cwd: Option.Option<string>) => Effect.Effect<string>;
  readonly resolve: (root: string) => Effect.Effect<Project, NotListed | ProjectUnresolved>;
  readonly scopeRoot: (cwd: Option.Option<string>, scope: PolicyScope) => Effect.Effect<Option.Option<string>>;
}

/**
 * The port through which Policies and commands resolve the repository's project, root and stack roots; built from a
 * configuration's settings with `projectResolverFor`, provided where the Policies are listed.
 */
export class ProjectResolver extends Context.Service<ProjectResolver, ProjectResolverApi>()('@studio/harness-kit/features/project/model/project-resolver/ProjectResolver') {}
