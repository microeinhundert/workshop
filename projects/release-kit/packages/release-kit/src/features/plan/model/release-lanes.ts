import { Array, Function, Option, pipe, Predicate, Record, Result, String, Struct } from 'effect';

import { carries, type FilesTarget, type Lane, laneDistTag, type LaneSource, type LaneSourceKind, type NpmTarget, type PagesTarget, type ReleaseConfig, type Target } from '#src/features/config/model/release-config.ts';
import type { ObservedNpmTarget } from '#src/features/observe/model/observed-state.ts';
import { preTagOf } from '#src/features/plan/model/prerelease-train.ts';
import { type ReleaseEvent, ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';

/**
 * The dist-tag npm installs by default, which a stable version's first lane carries it under.
 */
const LATEST = 'latest';

/**
 * The lanes of a configuration whose source passes a test, by name.
 */
const lanesWhere = (config: ReleaseConfig, test: Predicate.Predicate<LaneSource>) => {
  return pipe(
    Record.toEntries(config.lanes),
    Array.filterMap(([name, lane]) => {
      if (!test(lane.source)) {
        return Result.failVoid;
      }

      return Result.succeed(name);
    }),
    Array.sort(String.Order),
  );
};

/**
 * Whether a lane source is the given literal one.
 */
const isSource = (literal: LaneSourceKind) => {
  return (source: LaneSource) => {
    return source === literal;
  };
};

/**
 * Whether a lane source is a `push` naming a branch.
 */
const pushesTo = (branch: string) => {
  return (source: LaneSource) => {
    return Predicate.isObject(source) && Array.contains(source.push.branches, branch);
  };
};

/**
 * The lanes a manual run starts: the lane its `deploy` names where it is declared,
 * else its `dispatch` lanes and, on the default branch, the `release` lanes.
 */
const dispatchLanes = (config: ReleaseConfig, lane: Option.Option<string>, onDefaultBranch: boolean) => {
  return Option.match(lane, {
    onNone: () => {
      const releases = onDefaultBranch ? lanesWhere(config, isSource('release')) : [];

      return Array.sort(Array.appendAll(lanesWhere(config, isSource('dispatch')), releases), String.Order);
    },
    onSome: (name) => {
      return Array.filter([name], (declared) => {
        return Record.has(config.lanes, declared);
      });
    },
  });
};

/**
 * The lanes an event starts, by name: a push to the default branch the `release` lanes, and any
 * push the `push` lanes naming its branch; a pull request the `pull_request` lanes; a manual
 * run {@link dispatchLanes}. None where no lane accepts the event, which the plan refuses.
 */
export const acceptingLanes = (config: ReleaseConfig, event: ReleaseEvent, defaultBranch: string): readonly string[] => {
  return ReleaseEventSchema.match(event, {
    dispatch: ({ branch, deploy }) => {
      const lane = Option.map(Option.fromUndefinedOr(deploy), (input) => {
        return input.lane;
      });

      return dispatchLanes(config, lane, branch === defaultBranch);
    },
    pull_request: () => {
      return lanesWhere(config, isSource('pull_request'));
    },
    push: ({ branch }) => {
      const releases = branch === defaultBranch ? lanesWhere(config, isSource('release')) : [];

      return Array.sort(Array.appendAll(releases, lanesWhere(config, pushesTo(branch))), String.Order);
    },
  });
};

/**
 * Whether an event releases the Project's versioned targets: it starts the `release`
 * lanes, a push to the default branch or a manual run there that deploys nothing.
 */
export const releasesVersions = (config: ReleaseConfig, event: ReleaseEvent, defaultBranch: string) => {
  const releaseLanes = lanesWhere(config, isSource('release'));

  if (ReleaseEventSchema.guards.dispatch(event) && Predicate.isNotUndefined(event.deploy)) {
    return false;
  }

  return Array.some(acceptingLanes(config, event, defaultBranch), (lane) => {
    return Array.contains(releaseLanes, lane);
  });
};

/**
 * Whether a lane receives versioned releases and starts an `after` chain, so that a version lands there first.
 */
const startsChain = (lane: Lane) => {
  return lane.source === 'release' && Predicate.isUndefined(lane.after);
};

/**
 * The lanes that may receive a target's stable versions first: `release`
 * lanes that start an `after` chain and that the target carries, by name.
 */
export const firstReleaseLanes = (config: ReleaseConfig, target: Target) => {
  return pipe(
    Record.toEntries(config.lanes),
    Array.filterMap(([name, lane]) => {
      if (!startsChain(lane) || !carries(target, name, lane)) {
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
 * A lane of a target with the dist-tag that carries it.
 */
const stagingLane = (target: NpmTarget, lane: string): StagingLane => {
  return {
    distTag: laneDistTag(target, lane),
    lane,
  };
};

/**
 * The lane a target's stable version is staged into: of its {@link firstReleaseLanes}, the
 * one it carries under `latest`, else the only one; never one picked by its name, so a lane
 * left from a prerelease train does not take the stable versions. Where there are several
 * and none under `latest`, the notice that says so; none where there is no lane at all.
 */
const requireStableLane = (config: ReleaseConfig, target: NpmTarget, version: string): Result.Result<StagingLane, readonly string[]> => {
  const heads = firstReleaseLanes(config, target);

  const latest = Array.findFirst(heads, (lane) => {
    return laneDistTag(target, lane) === LATEST;
  });

  if (Option.isSome(latest)) {
    return Result.succeed(stagingLane(target, latest.value));
  }

  return Array.match(heads, {
    onEmpty: () => {
      return Result.fail([]);
    },
    onNonEmpty: ([only, ...others]) => {
      if (Array.isReadonlyArrayEmpty(others)) {
        return Result.succeed(stagingLane(target, only));
      }

      return Result.fail([
        `${target.workspace} ${version} is a stable version, but the target carries several \`release\` lanes that start a chain (${Array.join(heads, ', ')}) and none under \`latest\`, so release-kit cannot tell which one it goes to: carry one of them under \`latest\` (\`distTags\`), chain the others after it, or take them out of the target’s \`lanes\`.`,
      ]);
    },
  });
};

/**
 * The lane an npm target's version is staged into, with the dist-tag that carries it
 * ({@link laneDistTag}): a prerelease's is the `release` lane named after its pre tag, which a
 * prerelease train declares; a stable version's {@link requireStableLane}. Where there is none,
 * the notices that say why (none for a stable version of a target that carries no release lane).
 */
const requireReleaseLane = (config: ReleaseConfig, target: NpmTarget, version: string): Result.Result<StagingLane, readonly string[]> => {
  return Option.match(preTagOf(version), {
    onNone: () => {
      return requireStableLane(config, target, version);
    },
    onSome: (tag) => {
      const declared = Record.get(config.lanes, tag).pipe(
        Option.filter((lane) => {
          return startsChain(lane) && carries(target, tag, lane);
        }),
      );

      if (Option.isNone(declared)) {
        return Result.fail([`${target.workspace} ${version} is a prerelease of \`${tag}\`, but the target carries no \`release\` lane named \`${tag}\`, so it is not released.`]);
      }

      return Result.succeed(stagingLane(target, tag));
    },
  });
};

/**
 * The configuration's npm target of a workspace, none where it has none.
 */
export const npmTargetOf = (config: ReleaseConfig, workspace: string) => {
  return Array.findFirst(config.targets, (candidate): candidate is NpmTarget => {
    return candidate.kind === 'npm' && candidate.workspace === workspace;
  });
};

/**
 * The configuration's Pages target of a workspace, none where it has none.
 */
export const pagesTargetOf = (config: ReleaseConfig, workspace: string) => {
  return Array.findFirst(config.targets, (candidate): candidate is PagesTarget => {
    return candidate.kind === 'pages' && candidate.workspace === workspace;
  });
};

/**
 * The configuration's `files` target of a workspace, none where it has none.
 */
export const filesTargetOf = (config: ReleaseConfig, workspace: string) => {
  return Array.findFirst(config.targets, (candidate): candidate is FilesTarget => {
    return candidate.kind === 'files' && candidate.workspace === workspace;
  });
};

/**
 * Whether a workspace's releases carry the files of a `files` target, whose gate alone then publishes them.
 */
export const releasesFiles = (config: ReleaseConfig, workspace: string) => {
  return Option.isSome(filesTargetOf(config, workspace));
};

/**
 * The lanes that may receive a version of a target without dist-tags first: for a
 * prerelease, the `release` lane named after its pre tag; for a stable version,
 * its `release` lanes that start a chain; each one the target carries, by name.
 */
export const versionReleaseLanes = (config: ReleaseConfig, target: FilesTarget | PagesTarget, version: string) => {
  return Option.match(preTagOf(version), {
    onNone: () => {
      return firstReleaseLanes(config, target);
    },
    onSome: (tag) => {
      return Record.get(config.lanes, tag).pipe(
        Option.filter((lane) => {
          return startsChain(lane) && carries(target, tag, lane);
        }),
        Option.match({
          onNone: Function.constant([]),
          onSome: Function.constant([tag]),
        }),
      );
    },
  });
};

/**
 * The notice of a prerelease no lane of its target takes.
 */
export const prereleaseLaneNotice = (label: string) => {
  return `${label} is a prerelease, but the target carries no \`release\` lane named after its pre tag, so it is not released.`;
};

/**
 * The lane a stable version of files that shares its release with no npm target goes to by default.
 */
export const STABLE_LANE = 'prod';

/**
 * The lane a version of files that shares its release with no npm target is released into
 * ({@link versionReleaseLanes}): a stable version's is {@link STABLE_LANE} where the target carries it, else its only
 * one. The notice that says why where there is none or no telling which.
 */
const requireOwnLane = (config: ReleaseConfig, target: FilesTarget, version: string): Result.Result<string, readonly string[]> => {
  const lanes = versionReleaseLanes(config, target, version);

  return Array.match(lanes, {
    onEmpty: () => {
      return Result.fail(Option.isSome(preTagOf(version)) ? [prereleaseLaneNotice(`${target.workspace} ${version}`)] : []);
    },
    onNonEmpty: ([only, ...others]) => {
      if (Array.contains(lanes, STABLE_LANE)) {
        return Result.succeed(STABLE_LANE);
      }

      if (Array.isReadonlyArrayEmpty(others)) {
        return Result.succeed(only);
      }

      return Result.fail([
        `${target.workspace} ${version} is a stable version, but the target carries several \`release\` lanes that start a chain (${Array.join(lanes, ', ')}) and none is \`${STABLE_LANE}\`, so release-kit cannot tell which one it goes to: call one \`${STABLE_LANE}\`, or name one in the target’s \`lanes\`.`,
      ]);
    },
  });
};

/**
 * The lane a `files` target's version is released into: beside an npm target of its workspace
 * the one npm's version is staged into ({@link requireReleaseLane}), since the two share one
 * GitHub Release, else {@link requireOwnLane}. The notices that say why where there is none.
 */
export const requireFilesLane = (config: ReleaseConfig, target: FilesTarget, version: string): Result.Result<string, readonly string[]> => {
  return Option.match(npmTargetOf(config, target.workspace), {
    onNone: () => {
      return requireOwnLane(config, target, version);
    },
    onSome: (sibling) => {
      return Result.map(requireReleaseLane(config, sibling, version), Struct.get('lane'));
    },
  });
};

/**
 * The release lane of the configuration's npm target for an observed one ({@link requireReleaseLane}).
 */
export const requireObservedLane = (config: ReleaseConfig, observed: Pick<ObservedNpmTarget, 'version' | 'workspace'>) => {
  return Option.match(npmTargetOf(config, observed.workspace), {
    onNone: Function.constant(Result.fail([])),
    onSome: (found) => {
      return requireReleaseLane(config, found, observed.version);
    },
  });
};
