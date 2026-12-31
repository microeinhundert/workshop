import { Array, pipe, Predicate, Record, String } from 'effect';

import { carries, type ReleaseConfig, type Target } from '#src/features/config/model/release-config.ts';

/**
 * The problem of a Pages target that carries more than one lane fed by releases or manual runs: GitHub Pages serves one
 * site per repository, so each such lane would deploy over the others.
 */
const siteLaneProblems = (lanes: ReleaseConfig['lanes'], target: Target, index: number): readonly string[] => {
  const deployed = pipe(
    Record.filter(lanes, (lane, name) => {
      return carries(target, name, lane);
    }),
    Record.keys,
    Array.sort(String.Order),
  );

  if (!Predicate.isTupleOfAtLeast(deployed, 2)) {
    return [];
  }

  return [`\`targets[${index}]\` carries the lanes ${Array.join(deployed, ', ')}, but a Pages target deploys the one site GitHub Pages serves: name one of them in \`targets[${index}].lanes\``];
};

/**
 * The problem of a second Pages target: GitHub Pages serves one
 * site per repository, so a later one would deploy over the first.
 */
const secondSiteProblems = (targets: readonly Target[], index: number): readonly string[] => {
  const earlier = Array.some(Array.take(targets, index), (other) => {
    return other.kind === 'pages';
  });

  if (!earlier) {
    return [];
  }

  return [`\`targets[${index}]\` is a second Pages target, but GitHub Pages serves one site per repository: release one site per repository, and remove the other`];
};

/**
 * The problems of a target as a site GitHub Pages serves; none for a target of another kind.
 */
export const siteTargetProblems = ({ lanes, targets }: ReleaseConfig, target: Target, index: number): readonly string[] => {
  if (target.kind !== 'pages') {
    return [];
  }

  return [...siteLaneProblems(lanes, target, index), ...secondSiteProblems(targets, index)];
};
