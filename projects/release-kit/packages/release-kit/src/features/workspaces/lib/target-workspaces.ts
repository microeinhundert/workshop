import type { Workspace } from '@microeinhundert/workspaces';
import { Array, Effect, Function, Match, Option, Path, pipe, Record, Result, String } from 'effect';

import { type FilesTarget, type ReleaseConfig, siteScriptOf, type Target } from '#src/features/config/model/release-config.ts';
import { repositoryWorkspaces } from '#src/features/workspaces/api/workspace-manifests.ts';
import { repositorySlug, repositoryUrl } from '#src/features/workspaces/model/repository-slug.ts';
import { BuildScriptMissing, RepositoryMismatch, RepositoryUnnamed, WorkspaceNotFound } from '#src/features/workspaces/model/workspace-failures.ts';

/**
 * A target with the workspace it ships.
 */
export interface TargetWorkspace {
  readonly target: Target;
  readonly workspace: Workspace;
}

/**
 * The scripts release files are built with, each once.
 */
const fileScriptsOf = (files: FilesTarget['files']) => {
  return pipe(
    files,
    Array.filterMap(({ buildScript }) => {
      return Result.fromNullishOr(buildScript, Function.constUndefined);
    }),
    Array.dedupe,
  );
};

/**
 * What a target builds with scripts of its manifest, in words, and those scripts, each once.
 */
interface ScriptBuilds {
  readonly built: string;
  readonly scripts: readonly string[];
}

/**
 * The scripts a target's release files or its site are built with; none for an npm target.
 */
const scriptBuildsOf = (target: Target) => {
  return Match.value(target).pipe(
    Match.withReturnType<ScriptBuilds>(),
    Match.discriminatorsExhaustive('kind')({
      files: ({ files }) => {
        return {
          built: 'release files',
          scripts: fileScriptsOf(files),
        };
      },
      npm: () => {
        return {
          built: 'nothing',
          scripts: [],
        };
      },
      pages: (site) => {
        return {
          built: 'its site',
          scripts: [siteScriptOf(site)],
        };
      },
    }),
  );
};

/**
 * Checks that a workspace's manifest has every script the target's release files or site are built with, so that a
 * missing one is refused in the pull request that names it, not once the release builds.
 */
const checkBuildScripts = (workspace: Workspace, target: Target) => {
  const { built, scripts: named } = scriptBuildsOf(target);

  const missing = Array.filter(named, (script) => {
    return !Record.has(workspace.manifest.scripts ?? {}, script);
  });

  return Array.match(missing, {
    onEmpty: Function.constant(Effect.void),
    onNonEmpty: (scripts) => {
      return Effect.fail(
        BuildScriptMissing.make({
          fix: `Add the script to \`scripts\` in ${workspace.folder}/package.json, or name the one that builds it as \`buildScript\` in the configuration.`,
          message: `The ${target.kind} target ${target.workspace} builds ${built} with \`npm run ${Array.join(scripts, '` and `npm run ')}\`, which its manifest does not have.`,
        }),
      );
    },
  });
};

/**
 * Resolves the target and checks that every workspace it bundles is present, and every
 * script its release files or site are built with, before checking or planning a release.
 */
export const workspaceOf = Effect.fn('workspaceOf')(function* (workspaces: readonly Workspace[], target: Target) {
  const names = Array.map(workspaces, (workspace) => {
    return workspace.name;
  });

  const missing = Array.difference(target.bundles ?? [], names);

  if (Array.isReadonlyArrayNonEmpty(missing)) {
    return yield* WorkspaceNotFound.make({
      fix: "Correct the package names in `bundles` or add the missing workspaces to the root manifest's `workspaces`.",
      message: `The target \`${target.workspace}\` bundles workspaces the repository does not have: ${Array.join(missing, ', ')}.`,
    });
  }

  const found = Array.findFirst(workspaces, (workspace) => {
    return workspace.name === target.workspace;
  });

  const workspace = yield* Effect.fromOption(found, () => {
    return WorkspaceNotFound.make({
      fix: "Name a workspace of the repository in the target's `workspace`, by its package name, or add the workspace to the root manifest's `workspaces`.",
      message: `The ${target.kind} target names the workspace \`${target.workspace}\`, which the repository does not have; its workspaces are ${Array.join(names, ', ')}.`,
    });
  });

  yield* checkBuildScripts(workspace, target);

  return workspace;
});

/**
 * Checks that an npm target's manifest names the repository release-kit releases from as its
 * `repository.url`, which npm's trusted publishing and provenance compare with the repository
 * that publishes, so a missing or other repository fails here rather than at publishing.
 */
const checkRepository = Effect.fn('checkRepository')(function* (manifestFile: string, workspace: Workspace, repository: string) {
  const fix = `Set \`repository.type\` to \`git\` and \`repository.url\` to \`${repositoryUrl(repository)}\` in ${manifestFile}.`;

  return yield* Option.match(repositorySlug(workspace.manifest.repository), {
    onNone: () => {
      return Effect.fail(
        RepositoryUnnamed.make({
          fix,
          message: `The npm target ${workspace.name} names no \`repository.url\` of a GitHub repository in its manifest, which npm's trusted publishing and provenance need to match \`${repository}\`.`,
        }),
      );
    },
    onSome: (named) => {
      if (named === String.toLowerCase(repository)) {
        return Effect.void;
      }

      return Effect.fail(
        RepositoryMismatch.make({
          fix,
          message: `The npm target ${workspace.name} names the repository \`${named}\` in its manifest's \`repository.url\`, but release-kit releases from \`${repository}\`.`,
        }),
      );
    },
  });
});

/**
 * Each target of a configuration with its workspace, read from the repository the configuration file lies in, in the
 * order of `targets`. A target whose workspace the repository does not have fails, and so does an npm target whose
 * manifest does not name the given repository (`owner/name`) as its `repository.url`.
 */
export const targetWorkspaces = Effect.fn('targetWorkspaces')(function* (configFile: string, config: ReleaseConfig, repository: string) {
  const path = yield* Path.Path;
  const { root, workspaces } = yield* repositoryWorkspaces(configFile);

  return yield* Effect.forEach(
    config.targets,
    (target) => {
      return Effect.gen(function* () {
        const workspace = yield* workspaceOf(workspaces, target);

        if (target.kind === 'npm') {
          yield* checkRepository(path.join(root, workspace.folder, 'package.json'), workspace, repository);
        }

        const resolved: TargetWorkspace = {
          target,
          workspace,
        };

        return resolved;
      });
    },
    {
      concurrency: 1,
    },
  );
});
