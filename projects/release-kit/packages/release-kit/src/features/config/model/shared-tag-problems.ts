import { Array, Function, Option } from 'effect';

import type { ReleaseConfig, Target } from '#src/features/config/model/release-config.ts';
import { tagTemplate } from '#src/features/plan/model/release-tag.ts';

/**
 * The problem of a target tagged otherwise than the first target of its workspace: a workspace's targets share one tag
 * and one GitHub Release per version.
 */
const tagProblems = (targets: readonly Target[], target: Target, index: number): readonly string[] => {
  const first = Array.findFirstWithIndex(targets, (other) => {
    return other.workspace === target.workspace;
  });

  return Option.match(first, {
    onNone: Function.constant([]),
    onSome: ([other, otherIndex]) => {
      if (tagTemplate(other) === tagTemplate(target)) {
        return [];
      }

      return [
        `\`targets[${index}]\` is tagged \`${tagTemplate(target)}\`, but \`targets[${otherIndex}]\`, which ships the same workspace, \`${tagTemplate(other)}\`: the targets of a workspace share one tag and one GitHub Release per version; give them the same \`tag\``,
      ];
    },
  });
};

/**
 * The problems of the targets that share a workspace, and so a release, under tags of their own, target by target.
 */
export const sharedTagProblems = (config: ReleaseConfig): readonly string[] => {
  return Array.flatMap(config.targets, (target, index) => {
    return tagProblems(config.targets, target, index);
  });
};
