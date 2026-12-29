import { Array, Function, Match, pipe, Predicate, Record, Result, String } from 'effect';

import { carries, type Lane, type ReleaseConfig, type Target } from '#src/features/config/model/release-config.ts';

/**
 * How a release into a target's lane is approved: not at all, by npm's two-factor approval of the staged publish
 * (`release-kit approve`), by a manual run of the release workflow or `release-kit deploy` that signs an npm target's
 * lane off, by a manual run of the release workflow only (`workflow-run`, a Pages site's lane, which `release-kit
 * deploy` refuses), or by the environment's required reviewers.
 */
type ApprovalMechanism = 'manual-run' | 'none' | 'npm-staging' | 'reviewers' | 'workflow-run';

/**
 * A target's lane and how releases into it are approved.
 */
export interface LaneApproval {
  readonly lane: string;
  readonly mechanism: ApprovalMechanism;
  readonly workspace: string;
}

/**
 * The configuration's lanes as `[name, lane]`, by name.
 */
export const lanesByName = (config: ReleaseConfig) => {
  return pipe(
    Record.toEntries(config.lanes),
    Array.sortWith(([name]) => {
      return name;
    }, String.Order),
  );
};

/**
 * How an npm target's lane with approval is approved: its first `release` lane,
 * the one versions are staged into, by npm staging; any other by a manual run.
 */
const npmMechanism = (lane: Lane): ApprovalMechanism => {
  if (lane.source !== 'release' || Predicate.isNotUndefined(lane.after)) {
    return 'manual-run';
  }

  return 'npm-staging';
};

/**
 * How a lane with approval of a target of a kind other than npm is approved: by the
 * environment's reviewers where the repository can have them, else by a manual run
 * of the release workflow, since `release-kit deploy` deploys npm targets only.
 */
const otherMechanism = (reviewersAvailable: boolean): ApprovalMechanism => {
  if (!reviewersAvailable) {
    return 'workflow-run';
  }

  return 'reviewers';
};

/**
 * How a target's lane is approved: with no approval not at all, an npm target's by {@link npmMechanism}, and so the
 * files beside it; a Pages target's by {@link otherMechanism}.
 */
const mechanismOf = (target: Target, lane: Lane, reviewersAvailable: boolean): ApprovalMechanism => {
  if (!lane.approval) {
    return 'none';
  }

  return Match.value(target).pipe(
    Match.discriminatorsExhaustive('kind')({
      // Approval of files alone is refused when the configuration loads, so the lane's approval is the npm target's.
      files: () => {
        return npmMechanism(lane);
      },
      npm: () => {
        return npmMechanism(lane);
      },
      pages: () => {
        return otherMechanism(reviewersAvailable);
      },
    }),
  );
};

/**
 * How releases into each target's lane are approved, by lane, then by the targets' order in the configuration.
 */
export const laneApprovals = (config: ReleaseConfig, reviewersAvailable: boolean): readonly LaneApproval[] => {
  return Array.flatMap(lanesByName(config), ([name, lane]) => {
    return Array.filterMap(config.targets, (target) => {
      if (!carries(target, name, lane)) {
        return Result.failVoid;
      }

      return Result.succeed({
        lane: name,
        mechanism: mechanismOf(target, lane, reviewersAvailable),
        workspace: target.workspace,
      });
    });
  });
};

/**
 * What an approval mechanism means for the person who gives it.
 */
const mechanismText = (mechanism: ApprovalMechanism) => {
  return Match.value(mechanism).pipe(
    Match.when('manual-run', Function.constant('a manual run of the release workflow or `release-kit deploy` signs it off')),
    Match.when('none', Function.constant('no approval')),
    Match.when('npm-staging', Function.constant('npm two-factor approval of the staged publish (`release-kit approve`)')),
    Match.when('reviewers', Function.constant("the environment's required reviewers")),
    Match.when('workflow-run', Function.constant('a manual run of the release workflow signs it off')),
    Match.exhaustive,
  );
};

/**
 * Each target's lane and how it is approved, as Markdown list items.
 */
export const approvalLines = (approvals: readonly LaneApproval[]) => {
  return Array.map(approvals, (approval) => {
    return `- \`${approval.lane}\` of \`${approval.workspace}\`: ${mechanismText(approval.mechanism)}`;
  });
};
