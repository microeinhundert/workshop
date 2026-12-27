import { Array, Effect, Option, Predicate, Struct } from 'effect';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { advances, deploymentOf, isFilesDeployment, laneEnvironment, rejects, withStatus } from '#src/features/observe/model/deployments.ts';
import { REJECTION_MARKER } from '#src/features/observe/model/rejection.ts';
import { type LaneOfTarget, openDeployment } from '#src/features/plan/model/lane-history.ts';
import { releasesFiles } from '#src/features/plan/model/release-lanes.ts';
import type { LaneRelease } from '#src/features/plan/model/release-plan.ts';
import { currentRun } from '#src/shared/api/current-run.ts';
import { GitHub } from '#src/shared/api/github.ts';
import type { Deployment, DeploymentStatus, RecordedFile } from '#src/shared/model/github-records.ts';

/**
 * What a lane's Deployment is made of: the lane, the target (its workspace's package name) and version deployed, and
 * the release's tag, the ref it deploys.
 */
interface Deployed {
  /**
   * The version's release files, given for a `files` target alone, whose Deployment records them: they tell it from the
   * npm or Pages target of its workspace.
   */
  readonly files?: readonly RecordedFile[];
  readonly lane: string;
  readonly tag: string;
  readonly version: string;
  readonly workspace: string;
}

/**
 * Where a deployed version's Deployments in its lane are.
 */
export const historyOf = (config: ReleaseConfig, deployed: Deployed): LaneOfTarget => {
  return {
    environment: laneEnvironment(config.name, deployed.lane),
    workspace: deployed.workspace,
  };
};

/**
 * The Deployments of a deployed version's lane, newest first: those of `files` targets for a version of one, and those
 * of npm and Pages targets for any other, since a `files` target may share its workspace with one of them.
 */
export const laneDeployments = Effect.fn('laneDeployments')(function* (config: ReleaseConfig, deployed: Deployed) {
  const gitHub = yield* GitHub;
  const deployments = yield* gitHub.deployments(laneEnvironment(config.name, deployed.lane));

  return Array.filter(deployments, (deployment) => {
    return isFilesDeployment(deployment) === Predicate.isNotUndefined(deployed.files);
  });
});

/**
 * The newest Deployment of a version in its lane, whatever its state; none before one is made.
 */
export const laneDeployment = Effect.fn('laneDeployment')(function* (config: ReleaseConfig, deployed: Deployed) {
  const deployments = yield* laneDeployments(config, deployed);

  return deploymentOf(deployments, deployed.workspace, deployed.version);
});

/**
 * What the payload of a `files` target's Deployment has beside every Deployment's; nothing for another target.
 */
const filesPayload = ({ files }: Deployed): Pick<Deployment['payload'], 'files' | 'kind'> => {
  if (Predicate.isUndefined(files)) {
    return {};
  }

  return {
    files,
    kind: 'files',
  };
};

/**
 * Creates a Deployment of a version in its lane on its tag, with no status yet, its payload naming the target, the
 * version, this run and the platform handle the deployment deploys, and for a `files` target its kind and files.
 */
const createDeployment = Effect.fn('createDeployment')(function* (config: ReleaseConfig, deployed: Deployed, handle: string) {
  const gitHub = yield* GitHub;
  const run = yield* currentRun;

  return yield* gitHub.createDeployment({
    environment: laneEnvironment(config.name, deployed.lane),
    payload: {
      ...filesPayload(deployed),
      handle,
      run,
      target: deployed.workspace,
      version: deployed.version,
    },
    ref: deployed.tag,
  });
});

/**
 * A found Deployment, or a new one of the version in its lane ({@link createDeployment}) where none was found.
 */
const orCreate = (config: ReleaseConfig, deployed: Deployed, handle: string) => {
  return Option.match({
    onNone: () => {
      return createDeployment(config, deployed, handle);
    },
    onSome: (found: Deployment) => {
      return Effect.succeed(found);
    },
  });
};

/**
 * The Deployment of a version in its lane, the one that settles its approval. Probe: the lane's newest Deployment of
 * the version, whatever its state. Action: a new one ({@link createDeployment}).
 */
export const versionDeployment = Effect.fn('versionDeployment')(function* (config: ReleaseConfig, deployed: Deployed, handle: string) {
  const found = yield* laneDeployment(config, deployed);

  return yield* orCreate(config, deployed, handle)(found);
});

/**
 * The Deployment a deployment of a version into its lane goes on with, among the lane's Deployments as a step already
 * read them, so that what the step decided from that read and what it goes on with or makes come from one snapshot:
 * the open one of the version, else a new one ({@link createDeployment}).
 */
export const openOrNewAmong = (deployments: readonly Deployment[]) => {
  return (config: ReleaseConfig, deployed: Deployed, handle: string) => {
    return orCreate(config, deployed, handle)(openDeployment(deployments, historyOf(config, deployed), deployed.version));
  };
};

/**
 * The Deployment a deployment of a version into its lane goes on with. Probe: an open Deployment of the version there
 * (one awaiting its sign-off, or one a cut-off run left). Action: a new one ({@link createDeployment}), since a
 * rollback deploys a version whose earlier Deployment there is finished.
 */
export const openOrNewDeployment = Effect.fn('openOrNewDeployment')(function* (config: ReleaseConfig, deployed: Deployed, handle: string) {
  const deployments = yield* laneDeployments(config, deployed);

  return yield* openOrNewAmong(deployments)(config, deployed, handle);
});

/**
 * Moves a Deployment to a state by adding a status; with {@link markRejected}, the only writes of a Deployment's
 * status release-kit has. Probe: the Deployment as it was read, which the status does not move where the table of
 * transitions says so ({@link advances}: it is closed, there already, or a `pending` would follow an earlier status),
 * and then nothing is written. Answers with the Deployment as the write leaves it ({@link withStatus}), which the next
 * write of a step is judged against, so a chain of writes never reads the Deployment as it was before the first.
 */
export const advance = Effect.fn('advance')(function* (deployment: Deployment, to: DeploymentStatus['state'], description: string) {
  const gitHub = yield* GitHub;

  if (!advances(deployment, to)) {
    return deployment;
  }

  const status: DeploymentStatus = {
    description,
    state: to,
  };

  yield* gitHub.createDeploymentStatus(deployment.id, status);

  return withStatus(deployment, status);
});

/**
 * Records a rejection on a Deployment: a `failure` status carrying the marker. Probe: the Deployment as it was read,
 * which takes the marker only where {@link rejects} says so (it is open or failed plainly, and records no rejection
 * yet), and else nothing is written. Answers with the Deployment as the write leaves it, so the caller reads off it
 * whether the rejection is recorded.
 */
export const markRejected = Effect.fn('markRejected')(function* (deployment: Deployment) {
  const gitHub = yield* GitHub;

  if (!rejects(deployment)) {
    return deployment;
  }

  const status: DeploymentStatus = {
    description: REJECTION_MARKER,
    state: 'failure',
  };

  yield* gitHub.createDeploymentStatus(deployment.id, status);

  return withStatus(deployment, status);
});

/**
 * Closes a Deployment whose version is rejected on another one: the marker on one that takes it ({@link markRejected}),
 * then on one still open, which carries it already under a status a job wrote over it ({@link advance}). Probe: the
 * Deployment as it was read, so nothing is written on a closed one.
 */
export const closeRejected = Effect.fn('closeRejected')(function* (deployment: Deployment) {
  const marked = yield* markRejected(deployment);

  yield* advance(marked, 'failure', REJECTION_MARKER);
});

/**
 * The draft GitHub Releases on a tag.
 */
export const draftsOn = Effect.fn('draftsOn')(function* (tag: string) {
  const gitHub = yield* GitHub;
  const found = yield* gitHub.releases(tag);

  return Array.filter(found, Struct.get('draft'));
});

/**
 * Publishes the draft GitHub Releases on a release's tag, with the latest badge or without it; none where the release
 * has a `files` target beside it, whose gate alone publishes the draft both share. Probe: the drafts on the tag, so a
 * second run publishes nothing.
 */
export const publishDrafts = Effect.fn('publishDrafts')(function* (config: ReleaseConfig, release: LaneRelease, makeLatest: boolean) {
  if (releasesFiles(config, release.workspace)) {
    return;
  }

  const gitHub = yield* GitHub;
  const drafts = yield* draftsOn(release.tag);

  yield* Effect.forEach(
    drafts,
    (draft) => {
      return gitHub.publishRelease(draft.id, {
        makeLatest,
        prerelease: release.prerelease,
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});
