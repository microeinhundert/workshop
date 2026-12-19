import { Array, Predicate, Record } from 'effect';

import { carries, type ReleaseConfig } from '#src/features/config/model/release-config.ts';

/**
 * The problems of the lanes npm stages into: an npm target stages every version into the first `release` lane it
 * carries (one without `after`), where a maintainer approves it with two-factor authentication, so the lane's
 * `approval` cannot be `false`.
 */
export const npmStagingProblems = (config: ReleaseConfig): readonly string[] => {
  return Array.flatMap(Record.toEntries(config.lanes), ([name, lane]) => {
    if (lane.approval || lane.source !== 'release' || Predicate.isNotUndefined(lane.after)) {
      return [];
    }

    return Array.flatMap(config.targets, (target, index) => {
      if (target.kind !== 'npm' || !carries(target, name, lane)) {
        return [];
      }

      return [`\`lanes.${name}.approval\` is \`false\`, but \`targets[${index}]\` is an npm target and npm stages every version into this lane until a maintainer approves it: set \`approval: true\``];
    });
  });
};
