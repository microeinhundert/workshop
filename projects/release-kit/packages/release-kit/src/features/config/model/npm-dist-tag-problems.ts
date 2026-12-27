import { Array, Option, Record } from 'effect';

import { carries, type ReleaseConfig, type Target } from '#src/features/config/model/release-config.ts';

/**
 * The problem of a lane an npm target's `distTags` names: one `lanes` does not declare or the target does not carry.
 */
const distTagProblem = (lanes: ReleaseConfig['lanes'], target: Target, index: number) => {
  return (name: string): readonly string[] => {
    return Option.match(Record.get(lanes, name), {
      onNone: () => {
        return [`\`targets[${index}].distTags\` names \`${name}\`, which \`lanes\` does not declare: declare it under \`lanes\` or remove it`];
      },
      onSome: (lane) => {
        if (carries(target, name, lane)) {
          return [];
        }

        return [`\`targets[${index}].distTags\` names \`${name}\`, a lane the target does not carry: add it to the target's \`lanes\` or remove it`];
      },
    });
  };
};

/**
 * The problems of the dist-tags an npm target names by lane; a target of another kind names none.
 */
export const distTagProblems = ({ lanes }: ReleaseConfig, target: Target, index: number): readonly string[] => {
  if (target.kind !== 'npm') {
    return [];
  }

  return Array.flatMap(Record.keys(target.distTags ?? {}), distTagProblem(lanes, target, index));
};
