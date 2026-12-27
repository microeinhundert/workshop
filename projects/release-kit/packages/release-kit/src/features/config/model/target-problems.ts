import { Array, Function, Option, Record } from 'effect';

import { sourceName } from '#src/features/config/model/lane-source.ts';
import { distTagProblems } from '#src/features/config/model/npm-dist-tag-problems.ts';
import type { ReleaseConfig, Target } from '#src/features/config/model/release-config.ts';
import { siteTargetProblems } from '#src/features/config/model/site-target-problems.ts';
import { declinedBy } from '#src/features/kinds/model/target-kind.ts';

/**
 * How a message names a target's kind.
 */
const kindName = (target: Target) => {
  if (target.kind !== 'pages') {
    return target.kind;
  }

  return 'Pages';
};

/**
 * The problems of a target's `lanes` allow-list: a lane it names that `lanes` does not declare.
 */
const allowListProblems = (lanes: ReleaseConfig['lanes'], target: Target, index: number): readonly string[] => {
  return Array.flatMap(target.lanes ?? [], (name) => {
    return Option.match(Record.get(lanes, name), {
      onNone: () => {
        return [`\`targets[${index}].lanes\` names \`${name}\`, which \`lanes\` does not declare: declare it under \`lanes\` or remove it`];
      },
      onSome: (lane) => {
        return Option.match(declinedBy(target.kind, lane), {
          onNone: Function.constant([]),
          onSome: (reason) => {
            return [`\`targets[${index}].lanes\` names \`${name}\`, a \`${sourceName(lane.source)}\` lane, which a ${kindName(target)} target declines: ${reason}; remove it`];
          },
        });
      },
    });
  });
};

/**
 * The problem of a target that ships a workspace in a kind an earlier target already ships it in.
 */
const duplicateProblems = (targets: readonly Target[], target: Target, index: number): readonly string[] => {
  const earlier = Array.some(Array.take(targets, index), (other) => {
    return other.workspace === target.workspace && other.kind === target.kind;
  });

  if (!earlier) {
    return [];
  }

  return [`\`targets[${index}]\` ships \`${target.workspace}\` as \`${target.kind}\` again: a workspace has at most one target of each kind; remove one`];
};

/**
 * The problems of the targets, target by target: those a target of any kind has, then those of its kind
 * ({@link siteTargetProblems}, {@link distTagProblems}).
 */
export const targetProblems = (config: ReleaseConfig): readonly string[] => {
  return Array.flatMap(config.targets, (target, index) => {
    return [...duplicateProblems(config.targets, target, index), ...allowListProblems(config.lanes, target, index), ...siteTargetProblems(config, target, index), ...distTagProblems(config, target, index)];
  });
};
