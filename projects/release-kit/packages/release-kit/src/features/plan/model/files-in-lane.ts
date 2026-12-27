import { Option, Struct } from 'effect';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { laneEnvironment } from '#src/features/observe/model/deployments.ts';
import type { ObservedFiles, ObservedFilesVersion } from '#src/features/observe/model/observed-state.ts';
import { preTagOf } from '#src/features/plan/model/prerelease-train.ts';

/**
 * A version of a `files` target in its lane, as a run on a commit finds it, with the target's Deployments and every
 * version observed of it, the version included. `releasedWithoutFiles` names the versions npm has released into the
 * lane since the configuration has no such target any more.
 */
export interface FilesInLane {
  readonly commit: string;
  readonly config: ReleaseConfig;
  readonly lane: string;
  readonly observed: ObservedFilesVersion;
  readonly target: Pick<ObservedFiles, 'deployments' | 'workspace'> & {
    readonly releasedWithoutFiles: readonly string[];
    readonly versions: readonly ObservedFilesVersion[];
  };
}

/**
 * How a notice names a version.
 */
export const labelOf = ({ observed, target }: Pick<FilesInLane, 'observed' | 'target'>) => {
  return `${target.workspace} ${observed.version}`;
};

/**
 * Where the Deployments of a version's target in its lane are.
 */
export const historyOf = ({ config, lane, target }: FilesInLane) => {
  return {
    environment: laneEnvironment(config.name, lane),
    workspace: target.workspace,
  };
};

/**
 * What a version's release, its publication and what is said of it while it waits all name.
 */
export const releaseFields = ({ lane, observed, target }: FilesInLane) => {
  return {
    lane,
    prerelease: Option.isSome(preTagOf(observed.version)),
    tag: observed.tag.name,
    version: observed.version,
    workspace: target.workspace,
  };
};

/**
 * Whether npm has published a version, as its release and what it waits for name it; nothing without an npm target.
 */
export const npmFact = ({ observed }: FilesInLane) => {
  return Struct.pick(observed, ['npmPublished']);
};
