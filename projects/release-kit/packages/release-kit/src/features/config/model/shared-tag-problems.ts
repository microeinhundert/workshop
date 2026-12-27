import { Array, Function, Option } from 'effect';

import type { ReleaseConfig, Target } from '#src/features/config/model/release-config.ts';
import { tagTemplate } from '#src/features/plan/model/release-tag.ts';

/**
 * The problem of a target tagged otherwise than the first target of its workspace, where a `files` target attaches its
 * files to the release they share. An npm and a Pages target without one may have tags, and so releases, of their own.
 */
const tagProblems = (targets: readonly Target[], target: Target, index: number): readonly string[] => {
  const attachesFiles = Array.some(targets, (other) => {
    return other.workspace === target.workspace && other.kind === 'files';
  });

  if (!attachesFiles) {
    return [];
  }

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
        `\`targets[${index}]\` is tagged \`${tagTemplate(target)}\`, but \`targets[${otherIndex}]\`, which ships the same workspace, \`${tagTemplate(other)}\`: the files of a workspace are attached to the one GitHub Release its targets share; give them the same \`tag\``,
      ];
    },
  });
};

/**
 * The problems of the targets that share a workspace with a `files` target, and so a release, under tags of their own,
 * target by target.
 */
export const sharedTagProblems = (config: ReleaseConfig): readonly string[] => {
  return Array.flatMap(config.targets, (target, index) => {
    return tagProblems(config.targets, target, index);
  });
};
