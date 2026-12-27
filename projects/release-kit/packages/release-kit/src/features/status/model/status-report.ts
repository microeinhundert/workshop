import { Array, Function, Option, pipe, Record, Result } from 'effect';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { newestState } from '#src/features/observe/model/deployments.ts';
import type { ObservedNpmTarget, ObservedState } from '#src/features/observe/model/observed-state.ts';
import { intendedVersion } from '#src/features/plan/model/lane-history.ts';
import { type NpmLane, npmLanes } from '#src/features/plan/model/npm-lane-moves.ts';
import { npmTargetOf } from '#src/features/plan/model/release-lanes.ts';
import { approvalLines, type LaneApproval } from '#src/features/settings/model/lane-approvals.ts';
import { filesSection, removedFilesSection } from '#src/features/status/model/files-section.ts';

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
const laneLine = (observed: ObservedNpmTarget, deploymentsRead: boolean) => {
  return (lane: NpmLane) => {
    const current = Option.getOrElse(Record.get(observed.distTags, lane.distTag), Function.constant('unset'));

    if (!deploymentsRead) {
      return `- \`${lane.name}\` (dist-tag \`${lane.distTag}\`): intended unconfirmed, current ${current}, awaiting approval unconfirmed`;
    }

    const intended = Option.getOrElse(intendedVersion(observed.deployments, lane.history), Function.constant('none'));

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
const targetSection = (config: ReleaseConfig, deploymentsRead: boolean) => {
  return (observed: ObservedNpmTarget) => {
    const lanes = Option.match(npmTargetOf(config, observed.workspace), {
      onNone: Array.empty<NpmLane>,
      onSome: (target) => {
        return npmLanes(config, target);
      },
    });

    return [`### \`${observed.workspace}\``, '', ...Array.map(lanes, laneLine(observed, deploymentsRead)), ''];
  };
};

/**
 * How a Project's lanes are approved, how its GitHub settings drifted and which of them release-kit could not check,
 * as the settings check reads them.
 */
interface SettingsFindings {
  readonly approvals: readonly LaneApproval[];
  readonly drift: readonly string[];
  readonly unread: readonly string[];
}

/**
 * A message as a Markdown list item.
 */
const listItem = (message: string) => {
  return `- ${message}`;
};

/**
 * The settings section's lines: a warning per drifted setting, or that what release-kit checked is what `setup` makes;
 * then, apart from them, the settings it could not check, each with the read that was refused, so that none of them
 * reads as drifted or as set up.
 */
const settingsLines = (findings: SettingsFindings) => {
  const checked = Array.match(findings.drift, {
    onEmpty: () => {
      if (Array.isReadonlyArrayEmpty(findings.unread)) {
        return ['The GitHub settings are what `release-kit setup` makes.'];
      }

      return ['What release-kit could check of the GitHub settings is what `release-kit setup` makes.'];
    },
    onNonEmpty: Array.map(listItem),
  });

  const unchecked = Array.match(findings.unread, {
    onEmpty: Array.empty<string>,
    onNonEmpty: (unread) => {
      return ['', 'release-kit could not check these settings, so it reports nothing about them:', '', ...Array.map(unread, listItem)];
    },
  });

  return Array.appendAll(checked, unchecked);
};

/**
 * The Project a status is of: its configuration, and the file of it as the command was given it, which the commands the
 * status names are run with.
 */
interface StatusProject {
  readonly config: ReleaseConfig;
  readonly configFile: string;
}

/**
 * The status of a Project as Markdown: per npm target, each lane's intended and current release and what awaits
 * approval there; per `files` target, what each lane released and what its unfinished versions lack
 * ({@link filesSection}), and what is left of a removed one ({@link removedFilesSection}); how each target's lane is
 * approved; and the warnings about its GitHub settings, or that they are what `setup` makes, with the settings it could
 * not check named apart.
 */
export const statusReport = ({ config, configFile }: StatusProject, state: ObservedState, findings: SettingsFindings) => {
  const unread = Option.fromNullishOr(state.deploymentsUnread);

  const unreadNote = Option.match(unread, {
    onNone: Array.empty<string>,
    onSome: (reason) => {
      return [`release-kit could not read the Deployments, so it reports the intended releases and the versions awaiting approval as unconfirmed: ${reason}`, ''];
    },
  });

  const source = {
    config,
    configFile,
    deploymentsRead: Option.isNone(unread),
  };

  return Array.join(
    Array.flatten([
      [`## Status of ${config.name}`, ''],
      unreadNote,
      Array.flatMap(state.targets, targetSection(config, source.deploymentsRead)),
      Array.flatMap(state.files, filesSection(source)),
      Array.flatMap(state.removedFiles ?? [], removedFilesSection(source)),
      ['### Approval', '', ...approvalLines(findings.approvals), '', '### Settings', '', ...settingsLines(findings), ''],
    ]),
    '\n',
  );
};
