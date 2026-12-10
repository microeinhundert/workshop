import { Array, Function, Match, Option, pipe, Predicate, Record, Result, String } from 'effect';

import { carries, DEFAULT_NPM_SECRET, type Lane, laneDistTag, type LaneSource, type ReleaseConfig, type Target } from '#src/features/config/model/release-config.ts';
import { declinedBy } from '#src/features/kinds/model/target-kind.ts';

/**
 * The declared lanes of a configuration, by name.
 */
type Lanes = ReleaseConfig['lanes'];

/**
 * The name a lane source goes by in a message: the literal, or `push`.
 */
const sourceName = (source: LaneSource) => {
  if (Predicate.isString(source)) {
    return source;
  }

  return 'push';
};

/**
 * Whether a lane receives versioned releases.
 */
const isReleaseLane = (lane: Lane) => {
  return lane.source === 'release';
};

/**
 * The lanes an `after` chain visits from the given lane, the lane itself first, ending where a lane has no `after`, names
 * no lane, or comes back to a lane already visited, which it lists once more.
 */
const afterChain = (lanes: Lanes, visited: readonly [string, ...string[]]): readonly [string, ...string[]] => {
  const next = pipe(
    Record.get(lanes, Array.lastNonEmpty(visited)),
    Option.flatMap((lane) => {
      return Option.fromUndefinedOr(lane.after);
    }),
    Option.filter((name) => {
      return Record.has(lanes, name);
    }),
  );

  return Option.match(next, {
    onNone: Function.constant(visited),
    onSome: (name) => {
      if (Array.contains(visited, name)) {
        return Array.append(visited, name);
      }

      return afterChain(lanes, Array.append(visited, name));
    },
  });
};

/**
 * The loop of an `after` chain that comes back to its first lane, reported once, from the loop's first lane by name.
 */
const loopProblem = (lanes: Lanes, name: string): readonly string[] => {
  const chain = afterChain(lanes, [name]);
  const loop = Array.dropRight(chain, 1);
  const closes = Array.lastNonEmpty(chain) === name && Array.isReadonlyArrayNonEmpty(Array.drop(chain, 1));
  const first = Array.isReadonlyArrayNonEmpty(loop) && Array.min(loop, String.Order) === name;

  if (!closes || !first) {
    return [];
  }

  return [`\`lanes.${name}.after\` leads back to \`${name}\` (${Array.join(chain, ' → ')}): end the chain at a lane without \`after\``];
};

/**
 * The problem of an `after` that names the given lane, from the lane of the given name.
 */
const afterTargetProblem = (lanes: Lanes, name: string, after: string): readonly string[] => {
  return Option.match(Record.get(lanes, after), {
    onNone: () => {
      return [`\`lanes.${name}.after\` names \`${after}\`, which \`lanes\` does not declare: name a declared \`release\` lane`];
    },
    onSome: (previous) => {
      if (isReleaseLane(previous)) {
        return loopProblem(lanes, name);
      }

      return [`\`lanes.${name}.after\` names \`${after}\`, a \`${sourceName(previous.source)}\` lane: a release is promoted only from a \`release\` lane`];
    },
  });
};

/**
 * The problems of a lane's `after`: it chains a lane that is not a release lane, names no lane or a lane that is not a
 * release lane, or loops.
 */
const afterProblems = (lanes: Lanes, name: string, lane: Lane): readonly string[] => {
  if (Predicate.isUndefined(lane.after)) {
    return [];
  }

  if (!isReleaseLane(lane)) {
    return [`\`lanes.${name}.after\` chains a \`${sourceName(lane.source)}\` lane: only a \`release\` lane follows another; remove \`after\``];
  }

  return afterTargetProblem(lanes, name, lane.after);
};

/**
 * The problem of a lane's `verify`, which only a snapshot lane (`push` or `pull_request`) sets.
 */
const verifyProblems = (name: string, lane: Lane): readonly string[] => {
  if (Predicate.isUndefined(lane.verify)) {
    return [];
  }

  return Match.value(sourceName(lane.source)).pipe(
    Match.whenOr('push', 'pull_request', Function.constant([])),
    Match.when('release', () => {
      return [`\`lanes.${name}.verify\` is set on a \`release\` lane, which is always verified: remove it`];
    }),
    Match.when('dispatch', () => {
      return [`\`lanes.${name}.verify\` is set on a \`dispatch\` lane: only a \`push\` or \`pull_request\` lane opts into verification; remove it`];
    }),
    Match.exhaustive,
  );
};

/**
 * The problem of a lane's `instance`, which only a pull request lane sets.
 */
const instanceProblems = (name: string, lane: Lane): readonly string[] => {
  if (Predicate.isUndefined(lane.instance) || lane.source === 'pull_request') {
    return [];
  }

  return [`\`lanes.${name}.instance\` is set on a \`${sourceName(lane.source)}\` lane: only a \`pull_request\` lane has instances; remove it`];
};

/**
 * The problems of the declared lanes, lane by lane.
 */
const laneProblems = (lanes: Lanes): readonly string[] => {
  if (Record.isEmptyRecord(lanes)) {
    return ["`lanes` declares no lane: declare at least one, such as `prod: { approval: true, source: 'release' }`"];
  }

  return Array.flatMap(Record.toEntries(lanes), ([name, lane]) => {
    return [...afterProblems(lanes, name, lane), ...verifyProblems(name, lane), ...instanceProblems(name, lane)];
  });
};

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
const allowListProblems = (lanes: Lanes, target: Target, index: number): readonly string[] => {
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
 * The problem of a Pages target that carries more than one lane fed by releases or manual runs: GitHub Pages serves one
 * site per repository, so each such lane would deploy over the others.
 */
const siteLaneProblems = (lanes: Lanes, target: Target, index: number): readonly string[] => {
  if (target.kind !== 'pages') {
    return [];
  }

  const deployed = pipe(
    Record.filter(lanes, (lane, name) => {
      return carries(target, name, lane);
    }),
    Record.keys,
    Array.sort(String.Order),
  );

  if (deployed.length < 2) {
    return [];
  }

  return [`\`targets[${index}]\` carries the lanes ${Array.join(deployed, ', ')}, but a Pages target deploys the one site GitHub Pages serves: name one of them in \`targets[${index}].lanes\``];
};

/**
 * The dist-tags an npm target names by lane; a target of another kind names none.
 */
const distTagsOf = (target: Target) => {
  if (target.kind !== 'npm') {
    return {};
  }

  return target.distTags ?? {};
};

/**
 * The problem of a lane an npm target's `distTags` names: one `lanes` does not declare or the target does not carry.
 */
const distTagProblem = (lanes: Lanes, target: Target, index: number) => {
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
 * The problem of a second Pages target: GitHub Pages serves one site per repository, so a later one would deploy over
 * the first.
 */
const secondSiteProblems = (targets: readonly Target[], target: Target, index: number): readonly string[] => {
  const earlier = Array.some(Array.take(targets, index), (other) => {
    return other.kind === 'pages';
  });

  if (target.kind !== 'pages' || !earlier) {
    return [];
  }

  return [`\`targets[${index}]\` is a second Pages target, but GitHub Pages serves one site per repository: release one site per repository, and remove the other`];
};

/**
 * The problems of the targets, target by target.
 */
const targetProblems = (config: ReleaseConfig): readonly string[] => {
  return Array.flatMap(config.targets, (target, index) => {
    return [
      ...duplicateProblems(config.targets, target, index),
      ...allowListProblems(config.lanes, target, index),
      ...siteLaneProblems(config.lanes, target, index),
      ...secondSiteProblems(config.targets, target, index),
      ...Array.flatMap(Record.keys(distTagsOf(target)), distTagProblem(config.lanes, target, index)),
    ];
  });
};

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
const prereleaseProblems = (config: ReleaseConfig): readonly string[] => {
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

/**
 * The secret an npm target reads its token from, `secrets.npmToken` or the default.
 */
const secretOf = (target: Target) => {
  if (target.kind !== 'npm') {
    return DEFAULT_NPM_SECRET;
  }

  return target.secrets?.npmToken ?? DEFAULT_NPM_SECRET;
};

/**
 * The problems of the npm targets whose token secret differs from the first npm target's: the release job is one job
 * for every target of a Project and lists their staged versions with one token.
 */
const npmSecretProblems = (config: ReleaseConfig): readonly string[] => {
  const npmTargets = Array.filterMap(config.targets, (target, index) => {
    if (target.kind !== 'npm') {
      return Result.failVoid;
    }

    return Result.succeed({
      index,
      target,
    });
  });

  return Option.match(Array.head(npmTargets), {
    onNone: Function.constant([]),
    onSome: (first) => {
      return Array.flatMap(npmTargets, ({ index, target }) => {
        if (secretOf(target) === secretOf(first.target)) {
          return [];
        }

        return [
          `\`targets[${index}].secrets.npmToken\` is \`${secretOf(target)}\`, but \`targets[${first.index}]\` reads \`${secretOf(first.target)}\`: the release job holds one npm token for every target of a Project; name the same secret in every npm target, or split them into Projects`,
        ];
      });
    },
  });
};

/**
 * The problems of a decoded release configuration that its Schema cannot see, each naming the field and its fix: lanes
 * that `after`, a target's `lanes` or `distTags` or `prerelease` name but `lanes` does not declare or cannot serve, a lane
 * setting its source does not take, an `after` chain that loops, a workspace shipped twice in one kind and npm targets
 * naming different token secrets. None is
 * found in a configuration whose references hold.
 */
export const configProblems = (config: ReleaseConfig): readonly string[] => {
  return [...laneProblems(config.lanes), ...targetProblems(config), ...prereleaseProblems(config), ...npmSecretProblems(config)];
};
