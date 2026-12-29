import { Array, Function, Predicate, Record, Result } from 'effect';

import { isOfWorkspace, placedFiles, type PlacedFiles } from '#src/features/config/model/files-target-problems.ts';
import { carries, type ReleaseConfig, type Target } from '#src/features/config/model/release-config.ts';
import { firstReleaseLanes, STABLE_LANE } from '#src/features/plan/model/release-lanes.ts';

/**
 * The problem of a `files` target in a configuration without a lane it could be released into. A configuration without
 * any lane, and a target whose `lanes` names only lanes it declines, are reported as such.
 */
const releaseLaneProblems = ({ index, target }: PlacedFiles, lanes: ReleaseConfig['lanes']): readonly string[] => {
  const carried = Record.some(lanes, (lane, name) => {
    return carries(target, name, lane);
  });

  if (carried || Record.isEmptyRecord(lanes) || Predicate.isNotUndefined(target.lanes)) {
    return [];
  }

  return [`\`targets[${index}]\` is a files target, but \`lanes\` declares no \`release\` lane without \`after\`, which is where its files are released: declare one, such as \`prod: { approval: false, source: 'release' }\``];
};

/**
 * The problems of the lanes with approval a `files` target carries where its workspace has no npm target: npm's
 * approval of the version is the lane's, and nothing else approves files yet.
 */
const approvalProblems = ({ index, target }: PlacedFiles, config: ReleaseConfig): readonly string[] => {
  const approvedOnNpm = Array.some(config.targets, (other) => {
    return other.kind === 'npm' && isOfWorkspace(target)(other);
  });

  if (approvedOnNpm) {
    return [];
  }

  return Array.filterMap(Record.toEntries(config.lanes), ([name, lane]) => {
    if (!lane.approval || !carries(target, name, lane)) {
      return Result.failVoid;
    }

    return Result.succeed(
      `\`lanes.${name}.approval\` is \`true\`, but \`targets[${index}]\` is a files target without an npm target of its workspace, whose approval on npm would be the lane’s, and files alone cannot be approved yet: set \`approval: false\`, or name only lanes without approval in \`targets[${index}].lanes\``,
    );
  });
};

/**
 * The problem of a `files` target alone in its workspace whose stable versions could go to
 * several lanes, none of them {@link STABLE_LANE}. Beside an npm target the version's lane
 * there is the files' too, and a Pages target takes one lane only, which the files then share.
 */
const stableLaneProblems = ({ index, target }: PlacedFiles, config: ReleaseConfig): readonly string[] => {
  const lanes = firstReleaseLanes(config, target);

  const isShared = Array.some(config.targets, (other) => {
    return other.kind !== 'files' && isOfWorkspace(target)(other);
  });

  if (isShared || lanes.length < 2 || Array.contains(lanes, STABLE_LANE)) {
    return [];
  }

  return [`\`targets[${index}]\` is a files target alone in its workspace, and its stable versions could go to ${Array.join(lanes, ' or ')}: call the lane they go to \`${STABLE_LANE}\`, or name only that one in \`targets[${index}].lanes\``];
};

/**
 * The lanes a target's versions are released into first, as a message names them.
 */
const firstLanesText = (config: ReleaseConfig, target: Target) => {
  return Array.match(firstReleaseLanes(config, target), {
    onEmpty: Function.constant('none'),
    onNonEmpty: Array.join(', '),
  });
};

/**
 * The problems of a `files` target released into other lanes first than a target
 * of another kind of its workspace, whose release its files are attached to.
 */
const sharedLanesProblems = ({ index, target }: PlacedFiles, config: ReleaseConfig): readonly string[] => {
  const lanes = firstLanesText(config, target);

  return Array.flatMap(config.targets, (other, otherIndex) => {
    if (!isOfWorkspace(target)(other) || other.kind === 'files') {
      return [];
    }

    const otherLanes = firstLanesText(config, other);

    if (otherLanes === lanes) {
      return [];
    }

    return [`\`targets[${index}]\` is released into ${lanes}, but \`targets[${otherIndex}]\`, which ships the same workspace, into ${otherLanes}: the targets that share a GitHub Release are released into the same lanes; give both the same \`lanes\``];
  });
};

/**
 * The problems of the lanes of the `files` targets, target by target: none to be released
 * into, one whose approval nobody could give, several of which none is told to take the
 * stable versions, and others than those of the target its files are released with.
 */
export const filesLaneProblems = (config: ReleaseConfig): readonly string[] => {
  return Array.flatMap(placedFiles(config), (placed) => {
    return [...releaseLaneProblems(placed, config.lanes), ...approvalProblems(placed, config), ...stableLaneProblems(placed, config), ...sharedLanesProblems(placed, config)];
  });
};
