import { Array, Data, Option, Struct } from 'effect';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { haveReleased, isOpen } from '#src/features/observe/model/deployments.ts';
import type { ObservedVersion } from '#src/features/observe/model/observed-state.ts';
import { heldNotice, trainNotice } from '#src/features/plan/model/plan-notices.ts';
import { VersionOrder } from '#src/features/plan/model/version-order.ts';
import { carriesAsset } from '#src/shared/model/github-records.ts';
import { type RegistryVersion, tarballName } from '#src/shared/model/npm-records.ts';

/**
 * What the plan does about one observed version of an npm target: release it, list it
 * as awaiting approval, finish its approval, record a late approval as superseded,
 * delete the draft left on its rejection, or note something a person should read.
 */
export type VersionDecision = Data.TaggedEnum<{
  readonly Approved: {
    readonly [Key in never]: never;
  };
  readonly AwaitingApproval: {
    readonly [Key in never]: never;
  };
  readonly Notice: {
    readonly notice: string;
  };
  readonly Rejected: {
    readonly [Key in never]: never;
  };
  readonly Release: {
    readonly [Key in never]: never;
  };
  readonly Superseded: {
    readonly [Key in never]: never;
  };
}>;

/**
 * Builds and matches version decisions.
 */
export const VersionDecision = Data.taggedEnum<VersionDecision>();

/**
 * The version decided about: an observed version of a target's workspace.
 */
interface DecidedVersion {
  /**
   * Whether the Project's pending changesets bump the version's
   * workspace, so that its release pull request versions it anew.
   */
  readonly bumped: boolean;
  readonly config: ReleaseConfig;
  /**
   * Whether it is the manifest's version (the one a run can build),
   * rather than an earlier one with an open or rejected Deployment.
   */
  readonly current: boolean;
  /**
   * The intended release of the version's lane: the version of its newest Deployment there that succeeded.
   */
  readonly intended: Option.Option<string>;
  readonly observed: ObservedVersion;
  /**
   * Whether files are released with the version, so that their gate publishes its draft.
   */
  readonly withFiles: boolean;
  readonly workspace: string;
}

/**
 * How the summary names a version.
 */
const labelOf = ({ observed, workspace }: DecidedVersion) => {
  return `${workspace} ${observed.version}`;
};

/**
 * Whether the GitHub Releases on a version's tag carry its tarball whole.
 */
const hasAttachedTarball = ({ observed, workspace }: DecidedVersion) => {
  const asset = tarballName(workspace, observed.version);

  return Array.some(observed.releases, (release) => {
    return carriesAsset(release, asset);
  });
};

/**
 * Whether a draft GitHub Release is on a version's tag.
 */
const isDrafted = (observed: ObservedVersion) => {
  return Array.some(observed.releases, Struct.get('draft'));
};

/**
 * Whether the manifest's version still lacks its tag or its tarball on the GitHub Release, which a run releasing it
 * again makes, its steps' probes skipping what a cut-off run made.
 */
const isUnfinished = (version: DecidedVersion) => {
  if (!version.current) {
    return false;
  }

  return Option.isNone(version.observed.tag.commit) || !hasAttachedTarball(version);
};

/**
 * Whether a version is older than its lane's intended release, so that its approval came too late to move the lane.
 */
const isOlderThanIntended = ({ intended, observed }: DecidedVersion) => {
  return Option.exists(intended, (version) => {
    return VersionOrder(observed.version, version) < 0;
  });
};

/**
 * Whether a draft is left for the version's approval to finish. The gate of files released with
 * it publishes the draft, which may wait for a file long after npm's approval was finished: it
 * then counts only until the version's Deployment says that it is released or superseded.
 */
const awaitsPublication = ({ observed, withFiles }: DecidedVersion) => {
  const isFinished = Option.exists(observed.deployment, (deployment) => {
    return haveReleased([deployment], observed.version);
  });

  if (isFinished && withFiles) {
    return false;
  }

  return isDrafted(observed);
};

/**
 * The decisions for a version published on the registry: its approval is finished while a
 * draft ({@link awaitsPublication}) or an open Deployment is left, unless it is older than
 * the lane's intended release, which a late approval never moves back, so it is recorded as
 * superseded; one with neither (released before Deployments were recorded) is left alone.
 */
const decidePublished = (version: DecidedVersion): readonly VersionDecision[] => {
  if (!awaitsPublication(version) && !Option.exists(version.observed.deployment, isOpen)) {
    return [];
  }

  if (isOlderThanIntended(version)) {
    return [VersionDecision.Superseded()];
  }

  return [VersionDecision.Approved()];
};

/**
 * The decisions for a version on the registry: released again while {@link unfinished},
 * then awaiting approval while only staged, then {@link decidePublished}.
 */
const decideRegistered = (version: DecidedVersion, registry: RegistryVersion): readonly VersionDecision[] => {
  if (isUnfinished(version)) {
    return [VersionDecision.Release()];
  }

  if (registry.status !== 'staged') {
    return decidePublished(version);
  }

  return [VersionDecision.AwaitingApproval()];
};

/**
 * Whether a run in flight left something on a rejected version: a draft GitHub Release on its tag, or its publish
 * still staged on npm (staged after a maintainer's `reject` looked for it).
 */
const hasLeftovers = (observed: ObservedVersion) => {
  const staged = Option.exists(observed.registry, (registry) => {
    return registry.status === 'staged';
  });

  return staged || isDrafted(observed);
};

/**
 * The decisions for a version with a recorded rejection: never staged again, which the manifest's version notes, and
 * what a run in flight left after the rejection ({@link hasLeftovers}) is swept.
 */
const decideRejected = (version: DecidedVersion): readonly VersionDecision[] => {
  const notices = version.current
    ? [
        VersionDecision.Notice({
          notice: `${labelOf(version)} was rejected, so it is never staged again.`,
        }),
      ]
    : [];

  if (!hasLeftovers(version.observed)) {
    return notices;
  }

  return Array.append(notices, VersionDecision.Rejected());
};

/**
 * The decision for a manifest's version the registry lacks and no tag names: released, unless the Project's pending
 * changesets bump its workspace (the release pull request versions them, and merging it releases the new version, so
 * that no release ships changes its changesets leave pending), or it is a stable version of a Project in a prerelease
 * train, which makes no stable release until the train ends.
 */
const decideNew = (version: DecidedVersion) => {
  if (version.bumped) {
    return VersionDecision.Notice({
      notice: heldNotice(labelOf(version), version.workspace),
    });
  }

  const held = trainNotice(version.config, {
    version: version.observed.version,
    workspace: version.workspace,
  });

  return Option.match(held, {
    onNone: () => {
      return VersionDecision.Release();
    },
    onSome: (notice) => {
      return VersionDecision.Notice({
        notice,
      });
    },
  });
};

/**
 * The decisions for a version the registry lacks: the manifest's version is released unless it is
 * tagged (npm freed it on a rejection, so it is never staged again) or {@link decideNew} holds it
 * back; an earlier version left the registry by a rejection on npmjs.com, which a manual run records.
 */
const decideUnregistered = (version: DecidedVersion): readonly VersionDecision[] => {
  const label = labelOf(version);

  if (!version.current) {
    return [
      VersionDecision.Notice({
        notice: `${label} is no longer on the registry: if it was rejected on npmjs.com, record that with a manual run's \`reject\` input.`,
      }),
    ];
  }

  if (Option.isSome(version.observed.tag.commit)) {
    return [
      VersionDecision.Notice({
        notice: `${label} is tagged but not on the registry: it was rejected on npm, so it is never staged again.`,
      }),
    ];
  }

  return [decideNew(version)];
};

/**
 * The decisions for one observed version of an npm target.
 */
export const decideVersion = (version: DecidedVersion): readonly VersionDecision[] => {
  if (version.observed.rejected) {
    return decideRejected(version);
  }

  return Option.match(version.observed.registry, {
    onNone: () => {
      return decideUnregistered(version);
    },
    onSome: (registry) => {
      return decideRegistered(version, registry);
    },
  });
};
