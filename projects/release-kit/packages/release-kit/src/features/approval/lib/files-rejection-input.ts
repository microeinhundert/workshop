import { Array, Effect, Function, Option } from 'effect';

import { ApprovalRefused } from '#src/features/approval/model/approval-failures.ts';
import type { VersionReference } from '#src/features/approval/model/version-reference.ts';
import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { declaredFiles } from '#src/features/observe/lib/observe-files.ts';
import { releaseDeployments } from '#src/features/observe/lib/observe-project.ts';
import { deploymentOf, isFilesDeployment, isHeldByNpm } from '#src/features/observe/model/deployments.ts';
import { requireVersionLane } from '#src/features/plan/model/files-version-lane.ts';
import { preTagOf } from '#src/features/plan/model/prerelease-train.ts';
import { filesTargetOf, pagesTargetOf } from '#src/features/plan/model/release-lanes.ts';
import { releaseTag } from '#src/features/plan/model/release-tag.ts';
import type { FilesVersion } from '#src/features/steps/lib/files-rejection.ts';
import type { Deployment } from '#src/shared/model/github-records.ts';

/**
 * The refusal of a reference to a version of files that no lane of its target takes, with the planner's notices of why.
 */
const laneless = (config: ReleaseConfig, { version, workspace }: VersionReference, notices: readonly string[]) => {
  return ApprovalRefused.make({
    fix: 'Name a version a run tagged and drafted, as `release-kit status` shows it.',
    message: Array.match(notices, {
      onEmpty: Function.constant(`${config.name} releases ${workspace} ${version} into no lane, so there is no release of it to give up.`),
      onNonEmpty: Array.join(' '),
    }),
  });
};

/**
 * The refusal of a reference to a version whose files are released with a Pages site: its release waits for nobody, and
 * giving up its files alone would leave the site a release that can never be complete.
 */
const releasedWithSite = ({ version, workspace }: VersionReference) => {
  return ApprovalRefused.make({
    fix: `Release a newer version of ${workspace} instead, or rerun the run that began this one, which GitHub allows for 30 days.`,
    message: `${workspace} ${version} is released with its site in one run, which waits for no approval and no person’s file, so it cannot be given up.`,
  });
};

/**
 * The refusal of a reference to a version npm may still hold, whose npm target is removed with its `files` target:
 * giving up its files alone would leave it to be approved on npm.
 */
const stagedOnNpm = ({ version, workspace }: VersionReference) => {
  return ApprovalRefused.make({
    fix: `Put the npm and files targets of ${workspace} back, then reject the version on npm with \`release-kit reject\`.`,
    message: `${workspace} ${version} was staged on npm, whose target is removed as well, so its files are not given up alone.`,
  });
};

/**
 * The files and the tag a version of files is released with: those its Deployment names, whatever the configuration
 * says since, or the configuration's where it has no Deployment; none where it has neither.
 */
const namedRelease = (config: ReleaseConfig, { version, workspace }: VersionReference, deployment: Option.Option<Deployment>) => {
  const recorded = Option.map(deployment, ({ payload, ref }) => {
    return {
      files: payload.files ?? [],
      tag: ref,
    };
  });

  return Option.orElse(recorded, () => {
    return Option.map(filesTargetOf(config, workspace), (target) => {
      return {
        files: declaredFiles(target, version),
        tag: releaseTag(target, version),
      };
    });
  });
};

/**
 * The lane a referenced version of files is released into
 * ({@link requireVersionLane}), refused where there is none ({@link laneless}).
 */
const requireNamedLane = (config: ReleaseConfig, reference: VersionReference, deployment: Option.Option<Deployment>) => {
  const found = requireVersionLane(config, reference.workspace, {
    deployment,
    version: reference.version,
  });

  return Effect.fromResult(found).pipe(
    Effect.mapError((notices) => {
      return laneless(config, reference, notices);
    }),
  );
};

/**
 * What the Project's Deployments and its configuration say of a referenced version of files.
 */
interface NamedFiles {
  readonly deployment: Option.Option<Deployment>;
  readonly held: boolean;
  readonly release: Pick<FilesVersion, 'files' | 'tag'>;
}

/**
 * The referenced version in its release lane ({@link requireNamedLane}), refused
 * where npm may still hold it though its target is gone ({@link stagedOnNpm}).
 */
const versionInLane = Effect.fnUntraced(function* (config: ReleaseConfig, reference: VersionReference, { deployment, held, release }: NamedFiles) {
  if (held) {
    return yield* stagedOnNpm(reference);
  }

  const lane = yield* requireNamedLane(config, reference, deployment);

  const version: FilesVersion = {
    ...reference,
    ...release,
    lane,
    prerelease: Option.isSome(preTagOf(reference.version)),
  };

  return Option.some(version);
});

/**
 * A referenced version of files as it was made in its release lane: the lane, the tag and the files its Deployment
 * names, though the configuration may have no such target any more, or the configuration's where it has no Deployment
 * ({@link namedRelease}). None where neither knows the version; refused where no lane takes it ({@link laneless}),
 * where the files are released with a site ({@link releasedWithSite}; once their target is gone, one with a Deployment
 * is published already, or is a draft no site waits for, from before the site came or older than the one served, and
 * then may be given up) and where npm may still hold it
 * though its target is gone ({@link stagedOnNpm}).
 */
export const filesVersionOf = Effect.fn('filesVersionOf')(function* (config: ReleaseConfig, reference: VersionReference) {
  const { version, workspace } = reference;
  const isDeclared = Option.isSome(filesTargetOf(config, workspace));

  if (isDeclared && Option.isSome(pagesTargetOf(config, workspace))) {
    return yield* releasedWithSite(reference);
  }

  const deployments = yield* releaseDeployments(config);
  const deployment = deploymentOf(Array.filter(deployments, isFilesDeployment), workspace, version);
  const release = namedRelease(config, reference, deployment);

  if (Option.isNone(release)) {
    return Option.none<FilesVersion>();
  }

  return yield* versionInLane(config, reference, {
    deployment,
    held: !isDeclared && isHeldByNpm(deployments, workspace)(version),
    release: release.value,
  });
});
