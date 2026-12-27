import { Array, Function, Match, Option, pipe, Predicate, Record, String } from 'effect';

import { isReleaseLane, sourceName } from '#src/features/config/model/lane-source.ts';
import type { Lane, ReleaseConfig } from '#src/features/config/model/release-config.ts';

/**
 * The declared lanes of a configuration, by name.
 */
type Lanes = ReleaseConfig['lanes'];

/**
 * The lanes an `after` chain visits from the given lane, the lane itself first, ending where a lane has no `after`,
 * names no lane, or comes back to a lane already visited, which it lists once more.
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
export const laneProblems = (lanes: Lanes): readonly string[] => {
  if (Record.isEmptyRecord(lanes)) {
    return ["`lanes` declares no lane: declare at least one, such as `prod: { approval: true, source: 'release' }`"];
  }

  return Array.flatMap(Record.toEntries(lanes), ([name, lane]) => {
    return [...afterProblems(lanes, name, lane), ...verifyProblems(name, lane), ...instanceProblems(name, lane)];
  });
};
