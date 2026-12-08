import { Array, Function, Match, Option, Result } from 'effect';

import type { PublishOutcome } from '#src/features/kinds/model/publish-outcome.ts';
import type { Follower } from '#src/features/plan/model/follow-on.ts';
import type { Drift, LaneDeploy } from '#src/features/plan/model/lane-moves.ts';
import { awaitingLine } from '#src/features/plan/model/plan-summary.ts';
import type { LaneRelease, PlannedRelease, ReleasePlan } from '#src/features/plan/model/release-plan.ts';

/**
 * What the release stage did for one planned release: the release and what its `Publish` step left on the registry.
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
 * What the release stage did and found: each release's outcome, and the followers of the releases it published.
 */
export interface StageReport {
  readonly followers: readonly FollowerToCome[];
  readonly outcomes: readonly ReleaseOutcome[];
}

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
 * The line of a promotion awaiting a manual run's sign-off, naming the run's inputs.
 */
const signOffLine = (deploy: LaneDeploy) => {
  return `- ${deploy.workspace} ${deploy.version} to ${deploy.lane}: sign off with a manual run of the release workflow with \`target\` ${deploy.workspace}, \`version\` ${deploy.version} and \`lane\` ${deploy.lane}.`;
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
 * The run's job summary in Markdown: what the release stage did for each release, each approval it finished or
 * recorded as superseded, each rejected draft it deleted and each lane deployment it made, then every version awaiting
 * approval (those it staged and those the plan found waiting, with the commands that approve and reject it under the
 * Project's configuration file, and the promotions awaiting a manual run's sign-off), the drift it corrected, the
 * followers of the releases it published, then the plan's notices.
 */
export const runSummary = (configFile: string, plan: ReleasePlan, { followers, outcomes }: StageReport) => {
  const lines = Array.flatten([Array.map(outcomes, outcomeLine), Array.map(plan.approved, approvedLine), Array.map(plan.superseded, supersededLine), Array.map(plan.rejected, sweptLine), Array.map(plan.deploys, deployedLine)]);

  const done = Array.match(lines, {
    onEmpty: Function.constant('Nothing to release.'),
    onNonEmpty: (items) => {
      return Array.join(items, '\n');
    },
  });

  const staged = Array.filterMap(outcomes, ({ publish, release }) => {
    if (publish !== 'staged') {
      return Result.failVoid;
    }

    return Result.succeed(awaitingLine(configFile, release));
  });

  const waiting = Array.map(plan.awaitingApproval, (release) => {
    return awaitingLine(configFile, release);
  });

  const awaiting = section('Awaiting approval', Array.flatten([staged, waiting, Array.map(plan.signOffs, signOffLine)]));
  const drift = section('Drift', Array.map(plan.drift, driftLine));

  const notices = section(
    'Notices',
    Array.map(plan.notices, (line) => {
      return `- ${line}`;
    }),
  );

  const following = section('Followers to come', Array.map(followers, followerLine));

  return `## Release run of ${plan.project}\n\n${done}\n${awaiting}${drift}${following}${notices}`;
};
