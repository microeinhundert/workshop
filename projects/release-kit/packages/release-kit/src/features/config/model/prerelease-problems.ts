import { Array, Option, Predicate, Record } from 'effect';

import { isReleaseLane, sourceName } from '#src/features/config/model/lane-source.ts';
import { carries, type Lane, laneDistTag, type ReleaseConfig } from '#src/features/config/model/release-config.ts';

/**
 * The problems of the npm targets that would carry a prerelease train's lane under `latest` (`prod`'s default, or a
 * `distTags` entry), which a prerelease never takes.
 */
const latestTrainProblems = (config: ReleaseConfig, prerelease: string, lane: Lane): readonly string[] => {
  return Array.flatMap(config.targets, (target, index) => {
    if (target.kind !== 'npm' || !carries(target, prerelease, lane)) {
      return [];
    }

    if (laneDistTag(target, prerelease) !== 'latest') {
      return [];
    }

    return [`\`prerelease\` is \`${prerelease}\`, which \`targets[${index}]\` carries under \`latest\`: a prerelease never becomes \`latest\`; name the train after another lane, or set \`targets[${index}].distTags.${prerelease}\``];
  });
};

/**
 * The problems of a prerelease train's lane: it must be a `release` lane that starts its own chain (the train releases
 * into it first), and no npm target may carry it under `latest`.
 */
const trainLaneProblems = (config: ReleaseConfig, prerelease: string, lane: Lane): readonly string[] => {
  if (!isReleaseLane(lane)) {
    return [`\`prerelease\` is \`${prerelease}\`, whose lane is a \`${sourceName(lane.source)}\` lane: the train deploys to a \`release\` lane of its tag's name`];
  }

  if (!Predicate.isUndefined(lane.after)) {
    return [`\`prerelease\` is \`${prerelease}\`, whose lane follows \`${lane.after}\`: a train releases into its lane first; remove \`lanes.${prerelease}.after\``];
  }

  return latestTrainProblems(config, prerelease, lane);
};

/**
 * The problems of a prerelease train: its tag names no lane, or a lane it cannot deploy to ({@link trainLaneProblems}).
 */
export const prereleaseProblems = (config: ReleaseConfig): readonly string[] => {
  const { prerelease } = config;

  if (Predicate.isUndefined(prerelease)) {
    return [];
  }

  return Option.match(Record.get(config.lanes, prerelease), {
    onNone: () => {
      return [`\`prerelease\` is \`${prerelease}\`, but \`lanes\` declares no \`${prerelease}\` lane: declare \`${prerelease}: { approval: true, source: 'release' }\` for the train to deploy to`];
    },
    onSome: (lane) => {
      return trainLaneProblems(config, prerelease, lane);
    },
  });
};
