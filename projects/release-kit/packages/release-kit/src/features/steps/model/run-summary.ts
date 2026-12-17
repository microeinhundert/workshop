import { Array, Function, Match, Option, pipe, Result, String } from 'effect';

import type { PublishOutcome } from '#src/features/kinds/model/publish-outcome.ts';
import { siteAssetName } from '#src/features/kinds/model/target-kind.ts';
import type { Follower } from '#src/features/plan/model/follow-on.ts';
import type { Drift, LaneDeploy } from '#src/features/plan/model/lane-moves.ts';
import { awaitingLine, signOffLine } from '#src/features/plan/model/plan-summary.ts';
import type { LaneRelease, PlannedRelease, ReleasePlan } from '#src/features/plan/model/release-plan.ts';
import type { SiteRelease } from '#src/features/plan/model/site-plan.ts';

/**
 * What the release job did for one planned release: the release and what its `Publish` step left on the registry.
 */
export interface ReleaseOutcome {
  readonly publish: PublishOutcome;
  readonly release: PlannedRelease;
}

/**
 * The line of a release approved on the registry, whose GitHub Release the run published.
 */
const approvedLine = (release: LaneRelease) => {
  return `- ${release.workspace} ${release.version}: approved on npm; its GitHub Release is published and its Deployment to ${release.lane} succeeded.`;
};

/**
 * One release's line of the run summary.
 */
const outcomeLine = ({ publish, release }: ReleaseOutcome) => {
  const label = `${release.workspace} ${release.version}`;

  return Match.value(publish).pipe(
    Match.when('published', () => {
      return approvedLine(release);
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

/**
 * The line of a rejected release whose leftover draft the run deleted.
 */
const sweptLine = (release: LaneRelease) => {
  return `- ${release.workspace} ${release.version}: rejected; the draft GitHub Release left on ${release.tag} is deleted, the tag kept.`;
};

/**
 * A titled section of the summary holding the given lines, none where there are none.
 */
const section = (title: string, lines: readonly string[]) => {
  return Array.match(lines, {
    onEmpty: Function.constant(''),
    onNonEmpty: (items) => {
      return `\n### ${title}\n\n${Array.join(items, '\n')}\n`;
    },
  });
};

/**
 * A target of another Project following a release the run published: the follower, and the release it follows.
 */
export interface FollowerToCome {
  readonly follower: Follower;
  readonly release: Pick<LaneRelease, 'version' | 'workspace'>;
}

/**
 * What the release job did and found: each release's outcome, the Pages sites it released, and the followers of the
 * releases it found published.
 */
interface StageReport {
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
 * The line of a late approval the run recorded as superseded.
 */
const supersededLine = (release: LaneRelease) => {
  return `- ${release.workspace} ${release.version}: approved on npm after a newer release became ${release.lane}'s intended one, so its Deployment is superseded and its GitHub Release published without the latest badge.`;
};

/**
 * What a deploy job did, a line each: each approval it finished or recorded as superseded, each rejected draft it
 * deleted and each lane deployment it made.
 */
const settledLines = (plan: ReleasePlan) => {
  return Array.flatten([Array.map(plan.approved, approvedLine), Array.map(plan.superseded, supersededLine), Array.map(plan.rejected, sweptLine), Array.map(plan.deploys, deployedLine)]);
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
 * The release job's summary in Markdown: each release's outcome and each Pages site it released, then every version
 * awaiting approval (those it staged and those the plan found waiting, with the commands that approve and reject it
 * under the Project's configuration file), the followers of the releases it found published, then the plan's notices.
 * What the deploy jobs settle afterwards is in their own summaries ({@link deploySummary}).
 */
export const runSummary = (configFile: string, plan: ReleasePlan, { followers, outcomes, sites }: StageReport) => {
  const done = pipe(
    Array.map(outcomes, outcomeLine),
    Array.appendAll(Array.map(sites, siteReleasedLine)),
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
 * What a deploy job did beside its plan.
 */
export interface DeployReport {
  /**
   * The followers of the releases the job published.
   */
  readonly followers: readonly FollowerToCome[];
  /**
   * The version whose rejection the job recorded from a manual run's `reject` input, none where it recorded none.
   */
  readonly recorded: Option.Option<Pick<LaneRelease, 'version' | 'workspace'>>;
}

/**
 * The line of a rejection made on npmjs.com that the job recorded from a manual run's `reject` input.
 */
const recordedLine = (release: Pick<LaneRelease, 'version' | 'workspace'>) => {
  return `- ${release.workspace} ${release.version}: its rejection on npmjs.com is recorded, so it is never staged again.`;
};

/**
 * A deploy job's summary in Markdown, of the part of the plan in its scope: the rejection it recorded from a manual
 * run's `reject` input, each approval it finished or recorded as superseded, each rejected draft it deleted and each
 * lane deployment it made ({@link settledLines}), then the promotions awaiting a manual run's sign-off, the drift it
 * corrected and the followers of the releases it published. None where the job had nothing of these to do, so a leg
 * that only keeps a version awaiting approval writes nothing. The plan's notices stay in the plan job's summary.
 */
export const deploySummary = (plan: ReleasePlan, { followers, recorded }: DeployReport) => {
  const done = pipe(Option.toArray(recorded), Array.map(recordedLine), Array.appendAll(settledLines(plan)));
  const awaiting = section('Awaiting sign-off', Array.map(plan.signOffs, signOffLine));
  const drift = section('Drift', Array.map(plan.drift, driftLine));
  const sections = pipe(awaiting, String.concat(drift), String.concat(followingSection(followers)));

  if (Array.isReadonlyArrayEmpty(done) && String.isEmpty(sections)) {
    return Option.none<string>();
  }

  return Option.some(`## Deployments of ${plan.project}\n\n${Array.join(done, '\n')}\n${sections}`);
};
