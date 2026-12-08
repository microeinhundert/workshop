import { Array, Function, Match, pipe, Predicate, Record, Result, String } from 'effect';

import type { Lane, ReleaseConfig, Target } from '#src/features/config/model/release-config.ts';
import { carries } from '#src/features/plan/model/release-lanes.ts';

/**
 * How a release into a target's lane is approved: not at all, by npm's two-factor approval of the staged publish
 * (`release-kit approve`), by the manual run that signs it off (`release-kit deploy`), or by the environment's required
 * reviewers.
 */
export type ApprovalMechanism = 'manual-run' | 'none' | 'npm-staging' | 'reviewers';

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
 * How an npm target's lane with approval is approved: its first `release` lane, the one versions are staged into, by
 * npm staging; any other by a manual run.
 */
const npmMechanism = (lane: Lane): ApprovalMechanism => {
  if (lane.source !== 'release' || Predicate.isNotUndefined(lane.after)) {
    return 'manual-run';
  }

  return 'npm-staging';
};

/**
 * How a lane with approval of a target of a kind other than npm is approved: by the environment's reviewers where the
 * repository can have them, else by a manual run.
 */
const otherMechanism = (reviewersAvailable: boolean): ApprovalMechanism => {
  if (!reviewersAvailable) {
    return 'manual-run';
  }

  return 'reviewers';
};

/**
 * How a target's lane is approved: with no approval not at all, an npm target's by {@link npmMechanism}; any other
 * kind's by the environment's reviewers where the repository can have them, else by a manual run.
 */
const mechanismOf = (target: Target, lane: Lane, reviewersAvailable: boolean): ApprovalMechanism => {
  if (!lane.approval) {
    return 'none';
  }

  return Match.value(target).pipe(
    Match.discriminatorsExhaustive('kind')({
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
    Match.when('manual-run', Function.constant('a manual run signs it off (`release-kit deploy`)')),
    Match.when('none', Function.constant('no approval')),
    Match.when('npm-staging', Function.constant('npm two-factor approval of the staged publish (`release-kit approve`)')),
    Match.when('reviewers', Function.constant("the environment's required reviewers")),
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
