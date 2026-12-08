import { Array, Function, Option, pipe, Predicate, Record, Result, String } from 'effect';

import { type Lane, laneDistTag, type NpmTarget, type ReleaseConfig } from '#src/features/config/model/release-config.ts';
import type { ObservedNpmTarget } from '#src/features/observe/model/observed-state.ts';
import { preTagOf } from '#src/features/plan/model/prerelease-train.ts';

/**
 * Whether a target carries a lane: its `lanes` allow-list names it, or it has none.
 */
const carries = (target: NpmTarget, lane: string) => {
  return Option.match(Option.fromUndefinedOr(target.lanes), {
    onNone: Function.constTrue,
    onSome: Array.contains(lane),
  });
};

/**
 * Whether a lane receives versioned releases and starts an `after` chain, so that a version lands there first.
 */
const startsChain = (lane: Lane) => {
  return lane.source === 'release' && Predicate.isUndefined(lane.after);
};

/**
 * The lanes that receive a target's stable versions first: `release` lanes that start an `after` chain and that the
 * target carries, by name.
 */
const firstReleaseLanes = (config: ReleaseConfig, target: NpmTarget) => {
  return pipe(
    Record.toEntries(config.lanes),
    Array.filterMap(([name, lane]) => {
      if (!startsChain(lane) || !carries(target, name)) {
        return Result.failVoid;
      }

      return Result.succeed(name);
    }),
    Array.sort(String.Order),
  );
};

/**
 * A lane a target's version is staged into, with the dist-tag that carries it there.
 */
export interface StagingLane {
  readonly distTag: string;
  readonly lane: string;
}

/**
 * The lane an npm target's version is staged into, with the dist-tag that carries it ({@link laneDistTag}): a
 * prerelease's is the `release` lane named after its pre tag, which a prerelease train declares; a stable version's the
 * first of {@link firstReleaseLanes}. Where there is none, the notices that say why (none for a stable version of a
 * target that carries no release lane).
 */
const requireReleaseLane = (config: ReleaseConfig, target: NpmTarget, version: string): Result.Result<StagingLane, readonly string[]> => {
  return Option.match(preTagOf(version), {
    onNone: () => {
      return Result.fromOption(Array.head(firstReleaseLanes(config, target)), Function.constant([])).pipe(
        Result.map((lane) => {
          return {
            distTag: laneDistTag(target, lane),
            lane,
          };
        }),
      );
    },
    onSome: (tag) => {
      const declared = Option.exists(Record.get(config.lanes, tag), startsChain);

      if (!declared || !carries(target, tag)) {
        return Result.fail([`${target.workspace} ${version} is a prerelease of \`${tag}\`, but the target carries no \`release\` lane named \`${tag}\`, so it is not released.`]);
      }

      return Result.succeed({
        distTag: laneDistTag(target, tag),
        lane: tag,
      });
    },
  });
};

/**
 * The release lane of the configuration's npm target for an observed one ({@link requireReleaseLane}).
 */
export const requireObservedLane = (config: ReleaseConfig, observed: Pick<ObservedNpmTarget, 'version' | 'workspace'>) => {
  const target = Array.findFirst(config.targets, (candidate): candidate is NpmTarget => {
    return candidate.kind === 'npm' && candidate.workspace === observed.workspace;
  });

  return Option.match(target, {
    onNone: () => {
      return Result.fail([]);
    },
    onSome: (found) => {
      return requireReleaseLane(config, found, observed.version);
    },
  });
};
