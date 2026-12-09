import { Array, Function, Option, pipe, Record, Result } from 'effect';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { newestState } from '#src/features/observe/model/deployments.ts';
import type { ObservedNpmTarget, ObservedState } from '#src/features/observe/model/observed-state.ts';
import { intendedVersion } from '#src/features/plan/model/lane-history.ts';
import { type NpmLane, npmLanes } from '#src/features/plan/model/lane-moves.ts';
import { npmTargetOf } from '#src/features/plan/model/release-lanes.ts';
import { approvalLines, type LaneApproval } from '#src/features/settings/model/lane-approvals.ts';

/**
 * The versions awaiting approval in a target's lane: those whose newest Deployment there is `pending`, newest first.
 */
const awaitingIn = (observed: ObservedNpmTarget, lane: NpmLane) => {
  return pipe(
    observed.deployments,
    Array.filter((deployment) => {
      return deployment.environment === lane.history.environment && deployment.payload.target === lane.history.workspace;
    }),
    Array.dedupeWith((first, second) => {
      return first.payload.version === second.payload.version;
    }),
    Array.filterMap((deployment) => {
      if (!Option.contains(newestState(deployment), 'pending')) {
        return Result.failVoid;
      }

      return Result.succeed(deployment.payload.version);
    }),
  );
};

/**
 * One lane of a target as a list item: the dist-tag carrying it, its intended release, its current release (where
 * the dist-tag points) and the versions awaiting approval there.
 */
const laneLine = (observed: ObservedNpmTarget) => {
  return (lane: NpmLane) => {
    const intended = Option.getOrElse(intendedVersion(observed.deployments, lane.history), Function.constant('none'));
    const current = Option.getOrElse(Record.get(observed.distTags, lane.distTag), Function.constant('unset'));

    const awaiting = Array.match(awaitingIn(observed, lane), {
      onEmpty: Function.constant(''),
      onNonEmpty: (versions) => {
        return `, awaiting approval ${Array.join(versions, ', ')}`;
      },
    });

    return `- \`${lane.name}\` (dist-tag \`${lane.distTag}\`): intended ${intended}, current ${current}${awaiting}`;
  };
};

/**
 * An observed npm target's section: its heading and a line per lane it carries.
 */
const targetSection = (config: ReleaseConfig) => {
  return (observed: ObservedNpmTarget) => {
    const lanes = Option.match(npmTargetOf(config, observed.workspace), {
      onNone: Array.empty<NpmLane>,
      onSome: (target) => {
        return npmLanes(config, target);
      },
    });

    return [`### \`${observed.workspace}\``, '', ...Array.map(lanes, laneLine(observed)), ''];
  };
};

/**
 * How a Project's lanes are approved, how its GitHub settings drifted and which of them the token could not read, as
 * the settings check reads them.
 */
export interface SettingsFindings {
  readonly approvals: readonly LaneApproval[];
  readonly drift: readonly string[];
  readonly unread: readonly string[];
}

/**
 * The status of a Project as Markdown: per npm target, each lane's intended and current release and what awaits
 * approval there; how each target's lane is approved; and the warnings about its GitHub settings, or that they are what
 * `setup` makes.
 */
export const statusReport = (config: ReleaseConfig, state: ObservedState, findings: SettingsFindings) => {
  const settings = Array.match(Array.appendAll(findings.drift, findings.unread), {
    onEmpty: Function.constant(['The GitHub settings are what `release-kit setup` makes.']),
    onNonEmpty: Array.map((warning) => {
      return `- ${warning}`;
    }),
  });

  return Array.join(Array.flatten([[`## Status of ${config.name}`, ''], Array.flatMap(state.targets, targetSection(config)), ['### Approval', '', ...approvalLines(findings.approvals), '', '### Settings', '', ...settings, '']]), '\n');
};
