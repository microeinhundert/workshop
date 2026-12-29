import type { Workspace } from '@microeinhundert/workspaces';
import { Array, Effect, Function, Path, Result } from 'effect';

import type { VersionReference } from '#src/features/approval/model/version-reference.ts';
import { AttachRefused } from '#src/features/attach/model/attach-failures.ts';
import { loadReleaseConfig } from '#src/features/config/lib/config-loading.ts';
import type { FilesTarget, ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { filesDeployments, npmSibling, observeFilesVersion } from '#src/features/observe/lib/observe-files.ts';
import { releaseDeployments } from '#src/features/observe/lib/observe-project.ts';
import { manifestVersion } from '#src/features/observe/lib/observed-facts.ts';
import { filesTargetOf } from '#src/features/plan/model/release-lanes.ts';
import { releaseTag } from '#src/features/plan/model/release-tag.ts';
import { repositoryWorkspaces } from '#src/features/workspaces/api/workspace-manifests.ts';
import { workspaceOf } from '#src/features/workspaces/lib/target-workspaces.ts';

/**
 * The version of a `files` target the checkout holds: the Project's configuration, and the path it was named by; the
 * repository's root and the target with its workspace; and the version.
 */
export interface CheckedOutVersion {
  readonly config: ReleaseConfig;
  readonly configFile: string;
  readonly root: string;
  readonly target: FilesTarget;
  readonly version: string;
  readonly workspace: Workspace;
}

/**
 * The commands that check a tag out as it is, fetched first, since the release workflow made it and not this machine.
 */
export const checkOutFix = (tag: string) => {
  return `Check the release's tag out with \`git fetch origin tag ${tag} && git switch --detach ${tag}\`, build the files there, then run the command again.`;
};

/**
 * The refusal of a reference to a package the Project releases no files of.
 */
const noFilesTarget = (config: ReleaseConfig, workspace: string) => {
  const names = Array.filterMap(config.targets, (target) => {
    if (target.kind !== 'files') {
      return Result.failVoid;
    }

    return Result.succeed(target.workspace);
  });

  return AttachRefused.make({
    fix: Array.match(names, {
      onEmpty: Function.constant("Name the Project's configuration that releases the files with `--config`; this one has no target of kind `files`."),
      onNonEmpty: (found) => {
        return `Name a version of ${Array.join(found, ' or ')}, as <package>@<version>.`;
      },
    }),
    message: `${config.name} has no files target \`${workspace}\`.`,
  });
};

/**
 * The version a reference names, which the checkout must hold: the workspace has a `files`
 * target in the configuration `--config` names, and its manifest is at that version.
 */
export const checkedOutVersion = Effect.fn('checkedOutVersion')(function* (configFlag: string, reference: VersionReference) {
  const { config, file } = yield* loadReleaseConfig(configFlag);

  const target = yield* Effect.fromOption(filesTargetOf(config, reference.workspace), () => {
    return noFilesTarget(config, reference.workspace);
  });

  const { root, workspaces } = yield* repositoryWorkspaces(file);
  const workspace = yield* workspaceOf(workspaces, target);
  const version = yield* manifestVersion(target, workspace);

  if (version !== reference.version) {
    return yield* AttachRefused.make({
      fix: checkOutFix(releaseTag(target, reference.version)),
      message: `This checkout has ${workspace.name} at ${version}, not at ${reference.version}, so what is built here is not that version.`,
    });
  }

  const checkedOut: CheckedOutVersion = {
    config,
    configFile: configFlag,
    root,
    target,
    version,
    workspace,
  };

  return checkedOut;
});

/**
 * The absolute folder of a checked-out version's workspace.
 */
export const workspaceFolder = Effect.fnUntraced(function* ({ root, workspace }: CheckedOutVersion) {
  const path = yield* Path.Path;

  return path.join(root, workspace.folder);
});

/**
 * What GitHub and npm hold of a checked-out version now: its Deployment, its tag, the GitHub Releases on it and its
 * files, and beside an npm target of its workspace whether npm has published it, which takes no npm login to read.
 */
export const releasedVersion = Effect.fn('releasedVersion')(function* ({ config, target, version, workspace }: CheckedOutVersion) {
  const deployments = yield* releaseDeployments(config);

  return yield* observeFilesVersion(
    {
      deployments: filesDeployments(deployments, workspace.name),
      sibling: yield* npmSibling(config, workspace.name, deployments),
      target,
      workspace,
    },
    version,
  );
});
