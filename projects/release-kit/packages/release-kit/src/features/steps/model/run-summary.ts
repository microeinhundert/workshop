import { Array, Function, Match, Option, pipe, Predicate, Result, String } from 'effect';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import type { PublishOutcome } from '#src/features/kinds/model/publish-outcome.ts';
import { siteAssetName } from '#src/features/kinds/model/target-kind.ts';
import type { Follower } from '#src/features/plan/model/follow-on.ts';
import type { Drift, LaneDeploy } from '#src/features/plan/model/lane-moves.ts';
import { awaitingLine, section, signOffLine } from '#src/features/plan/model/plan-summary.ts';
import { releasesFiles } from '#src/features/plan/model/release-lanes.ts';
import type { LaneRelease, PlannedRelease, ReleasePlan } from '#src/features/plan/model/release-plan.ts';
import type { SiteRelease } from '#src/features/plan/model/site-plan.ts';
import { waitingLine } from '#src/features/plan/model/waiting-files.ts';
import { type DraftedFiles, draftedLine, givenUpLine, type PublishedFiles, publishedLine } from '#src/features/steps/model/file-summary.ts';
import type { RecordedFile } from '#src/shared/model/github-records.ts';

/**
 * What the release job did for one planned release: the release and what its `Publish` step left on the registry.
 */
export interface ReleaseOutcome {
  readonly publish: PublishOutcome;
  readonly release: PlannedRelease;
}

/**
 * The line of a release approved on the registry, whose GitHub Release the run published, or which is published once it
 * has every release file where the workspace has a `files` target.
 */
const approvedLine = (config: ReleaseConfig) => {
  return (release: LaneRelease) => {
    const label = `${release.workspace} ${release.version}`;

    if (releasesFiles(config, release.workspace)) {
      return `- ${label}: approved on npm and its Deployment to ${release.lane} succeeded; its GitHub Release is published once it has every release file.`;
    }

    return `- ${label}: approved on npm; its GitHub Release is published and its Deployment to ${release.lane} succeeded.`;
  };
};

/**
 * One release's line of the run summary.
 */
const outcomeLine = (config: ReleaseConfig) => {
  return ({ publish, release }: ReleaseOutcome) => {
    const label = `${release.workspace} ${release.version}`;

    return Match.value(publish).pipe(
      Match.when('published', () => {
        return approvedLine(config)(release);
      }),
      Match.when('refused', () => {
        return `- ${label}: rejected, so it is never staged again.`;
      }),
      Match.when('staged', () => {
        return `- ${label}: staged on npm under \`${release.distTag}\`, tagged ${release.tag} with a draft GitHub Release; awaiting approval.`;
      }),
      Match.exhaustive,
    );
  };
};

/**
 * The line of a rejected release whose leftover draft the run deleted.
 */
const sweptLine = (release: LaneRelease) => {
  return `- ${release.workspace} ${release.version}: rejected; the draft GitHub Release left on ${release.tag} is deleted, the tag kept.`;
};

/**
 * A target of another Project following a release the run published: the follower, and the release it follows.
 */
export interface FollowerToCome {
  readonly follower: Follower;
  readonly release: Pick<LaneRelease, 'version' | 'workspace'>;
}

/**
 * What the release job did and found: each release's outcome, the Pages sites it released, the releases of files it
 * drafted, and the followers of the releases it found published, under the Project's configuration.
 */
interface StageReport {
  readonly config: ReleaseConfig;
  readonly files: readonly DraftedFiles[];
  readonly followers: readonly FollowerToCome[];
  readonly outcomes: readonly ReleaseOutcome[];
  readonly sites: readonly SiteRelease[];
}

/**
 * The line of a Pages site the run released: its GitHub Release, published, and the site build attached to it.
 */
const siteReleasedLine = (release: SiteRelease) => {
  return `- ${release.workspace} ${release.version}: released into ${release.lane}; its GitHub Release on ${release.tag} carries ${siteAssetName(release.workspace, release.version)}.`;
};

/**
 * The line of a follower whose next run adds a follow-on release.
 */
const followerLine = ({ follower, release }: FollowerToCome) => {
  return `- \`${follower.workspace}\` of ${follower.project} follows \`${release.workspace}\` ${release.version}: the next run of ${follower.project} adds a follow-on release to its release pull request.`;
};

/**
 * The line of a lane deployment the run made by moving a dist-tag: a promotion, a rollback or a sign-off given.
 */
const deployedLine = (deploy: LaneDeploy) => {
  const replacing = Option.match(Option.fromUndefinedOr(deploy.from), {
    onNone: Function.constant(''),
    onSome: (from) => {
      return `, replacing ${from}`;
    },
  });

  return `- ${deploy.workspace} ${deploy.version}: deployed to ${deploy.lane} under \`${deploy.distTag}\`${replacing}.`;
};

/**
 * The line of a late approval the run recorded as superseded, whose GitHub Release a `files` target beside it publishes
 * once it has every release file.
 */
const supersededLine = (config: ReleaseConfig) => {
  return (release: LaneRelease) => {
    const published = releasesFiles(config, release.workspace) ? 'is published without the latest badge once it has every release file' : 'published without the latest badge';

    return `- ${release.workspace} ${release.version}: approved on npm after a newer release became ${release.lane}'s intended one, so its Deployment is superseded and its GitHub Release ${published}.`;
  };
};

/**
 * What a deploy job did, a line each: each approval it finished or recorded as superseded, each rejected draft it
 * deleted, once where both targets of a workspace shared it, and each lane deployment it made.
 */
const settledLines = (config: ReleaseConfig, plan: ReleasePlan) => {
  const givenUp = Array.filter(plan.rejectedFiles, (rejection) => {
    return !Array.some(plan.rejected, (release) => {
      return release.tag === rejection.tag;
    });
  });

  return Array.flatten([Array.map(plan.approved, approvedLine(config)), Array.map(plan.superseded, supersededLine(config)), Array.map(plan.rejected, sweptLine), Array.map(givenUp, givenUpLine), Array.map(plan.deploys, deployedLine)]);
};

/**
 * The line of a lane's drift the run corrected.
 */
const driftLine = (drift: Drift) => {
  const pointed = Option.match(Option.fromUndefinedOr(drift.current), {
    onNone: Function.constant('was not set'),
    onSome: (current) => {
      return `pointed at ${current}`;
    },
  });

  return `- \`${drift.lane}\` of ${drift.workspace}: \`${drift.distTag}\` ${pointed}, not its intended release ${drift.intended}; moved back to ${drift.intended}.`;
};

/**
 * The followers of the releases a job published, as a section of its summary.
 */
const followingSection = (followers: readonly FollowerToCome[]) => {
  return section('Followers to come', Array.map(followers, followerLine));
};

/**
 * The release job's summary in Markdown: each release's outcome, each Pages site it released and each release of files
 * it drafted with what the draft carries, then every version
 * awaiting approval (those it staged and those the plan found waiting, with the commands that approve and reject it
 * under the Project's configuration file), the followers of the releases it found published, then the plan's notices.
 * What the deploy jobs settle afterwards is in their own summaries ({@link deploySummary}).
 */
export const runSummary = (configFile: string, plan: ReleasePlan, { config, files, followers, outcomes, sites }: StageReport) => {
  const done = pipe(
    Array.map(outcomes, outcomeLine(config)),
    Array.appendAll(Array.map(sites, siteReleasedLine)),
    Array.appendAll(Array.map(files, draftedLine(config))),
    Array.match({
      onEmpty: Function.constant('Nothing to release.'),
      onNonEmpty: (items) => {
        return Array.join(items, '\n');
      },
    }),
  );

  const staged = Array.filterMap(outcomes, ({ publish, release }) => {
    if (publish !== 'staged') {
      return Result.failVoid;
    }

    return Result.succeed(awaitingLine(configFile, release));
  });

  const waiting = Array.map(plan.awaitingApproval, (release) => {
    return awaitingLine(configFile, release);
  });

  const awaiting = section('Awaiting approval', Array.appendAll(staged, waiting));

  const notices = section(
    'Notices',
    Array.map(plan.notices, (line) => {
      return `- ${line}`;
    }),
  );

  return `## Release run of ${plan.project}\n\n${done}\n${awaiting}${followingSection(followers)}${notices}`;
};

/**
 * What a job did about the version a manual run's `reject` input names.
 */
export interface RejectionReport extends Pick<LaneRelease, 'lane' | 'version' | 'workspace'> {
  /**
   * The version's release files, given for a `files` target alone.
   */
  readonly files?: readonly RecordedFile[];
  /**
   * Whether the job recorded the rejection, or left it to the job of the version's lane.
   */
  readonly isRecorded: boolean;
}

/**
 * What a deploy job did beside its plan.
 */
export interface DeployReport {
  /**
   * The Project's configuration.
   */
  readonly config: ReleaseConfig;
  /**
   * The versions of files the job published.
   */
  readonly files: readonly PublishedFiles[];
  /**
   * The followers of the releases the job published.
   */
  readonly followers: readonly FollowerToCome[];
  /**
   * The version whose rejection the job recorded from a manual run's `reject` input or left to another lane's job, none
   * where it had none to record.
   */
  readonly rejection: Option.Option<RejectionReport>;
}

/**
 * The line of a rejection from a manual run's `reject` input: one the job recorded, made on npmjs.com or giving up the
 * version of a `files` target, or one it left to another lane's job.
 */
const rejectionLine = (release: RejectionReport) => {
  if (!release.isRecorded) {
    return `- ${release.workspace} ${release.version}: this job of another lane did not record its rejection, since the version is in ${release.lane}. Where no job of ${release.lane} recorded it, start the manual run again.`;
  }

  if (Predicate.isNotUndefined(release.files)) {
    return `- ${release.workspace} ${release.version}: given up, so its files are never released.`;
  }

  return `- ${release.workspace} ${release.version}: its rejection on npmjs.com is recorded, so it is never staged again.`;
};

/**
 * A deploy job's summary in Markdown, of the part of the plan in its scope: the rejection it recorded from a manual
 * run's `reject` input, each approval it finished or recorded as superseded, each rejected draft it deleted and each
 * lane deployment it made ({@link settledLines}), each version of files it published with what it carries, then the
 * promotions awaiting a manual run's sign-off, the versions waiting for a person's files (each with the command that
 * attaches them under the Project's configuration file), the drift it corrected and the followers of the releases it
 * published. None where the job had nothing of these to do, so a leg that only keeps a version awaiting approval writes
 * nothing. The plan's notices stay in the plan job's summary.
 */
export const deploySummary = (configFile: string, plan: ReleasePlan, { config, files, followers, rejection }: DeployReport) => {
  const done = pipe(Option.toArray(rejection), Array.map(rejectionLine), Array.appendAll(settledLines(config, plan)), Array.appendAll(Array.map(files, publishedLine)));
  const awaiting = section('Awaiting sign-off', Array.map(plan.signOffs, signOffLine));

  const waiting = section(
    'Waiting for files',
    Array.map(plan.waitingFiles, (version) => {
      return waitingLine(configFile, version);
    }),
  );

  const drift = section('Drift', Array.map(plan.drift, driftLine));
  const sections = pipe(awaiting, String.concat(waiting), String.concat(drift), String.concat(followingSection(followers)));

  if (Array.isReadonlyArrayEmpty(done) && String.isEmpty(sections)) {
    return Option.none<string>();
  }

  return Option.some(`## Deployments of ${plan.project}\n\n${Array.join(done, '\n')}\n${sections}`);
};
