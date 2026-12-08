import { Array, Function, Option, Order, pipe, Predicate, Record, Result, Schema, String } from 'effect';

import { type Lane, laneDistTag, LaneNameSchema, type NpmTarget, type ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { laneEnvironment } from '#src/features/observe/model/deployments.ts';
import type { ObservedNpmTarget, ObservedState } from '#src/features/observe/model/observed-state.ts';
import { finishedIn, intendedVersion, type LaneOfTarget, onceCurrent, rejectedIn } from '#src/features/plan/model/lane-history.ts';
import { preTagOf } from '#src/features/plan/model/prerelease-train.ts';
import { type ReleaseEvent, ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';
import { acceptingLanes, carries, npmTargetOf } from '#src/features/plan/model/release-lanes.ts';
import { releaseTag } from '#src/features/plan/model/release-tag.ts';
import { VersionOrder } from '#src/features/plan/model/version-order.ts';

/**
 * A deployment of a published release to a lane by moving the dist-tag that carries the lane: its workspace, version,
 * tag and lane, whether it is a prerelease, the dist-tag, and the lane's intended release it replaces, where the lane
 * had one (an older one for a promotion, a newer one for a rollback).
 */
export const LaneDeploySchema = Schema.Struct({
  distTag: Schema.NonEmptyString,
  from: Schema.NonEmptyString.pipe(Schema.optionalKey),
  lane: LaneNameSchema,
  prerelease: Schema.Boolean,
  tag: Schema.NonEmptyString,
  version: Schema.NonEmptyString,
  workspace: Schema.NonEmptyString,
});

/**
 * A lane deploy.
 */
export type LaneDeploy = typeof LaneDeploySchema.Type;

/**
 * A lane's drift, which the run corrects: the dist-tag that carries the lane points at another version than the lane's
 * intended release (`current`, absent where the dist-tag is not set).
 */
export const DriftSchema = Schema.Struct({
  current: Schema.NonEmptyString.pipe(Schema.optionalKey),
  distTag: Schema.NonEmptyString,
  intended: Schema.NonEmptyString,
  lane: LaneNameSchema,
  workspace: Schema.NonEmptyString,
});

/**
 * A drift.
 */
export type Drift = typeof DriftSchema.Type;

/**
 * A version a run makes its lane's intended release: an approval it finishes, or a deployment it makes.
 */
export interface LaneSettled {
  readonly lane: string;
  readonly version: string;
  readonly workspace: string;
}

/**
 * A lane an npm target carries and records Deployments in: its name and declaration, the dist-tag carrying it, and
 * where its Deployments of the target are.
 */
interface NpmLane {
  readonly distTag: string;
  readonly history: LaneOfTarget;
  readonly lane: Lane;
  readonly name: string;
}

/**
 * A lane of a configuration as an npm target carries it.
 */
const npmLane = (config: ReleaseConfig, target: NpmTarget, name: string, lane: Lane): NpmLane => {
  return {
    distTag: laneDistTag(target, name),
    history: {
      environment: laneEnvironment(config.name, name),
      workspace: target.workspace,
    },
    lane,
    name,
  };
};

/**
 * The `release` and `dispatch` lanes an npm target carries, by name.
 */
const npmLanes = (config: ReleaseConfig, target: NpmTarget) => {
  return pipe(
    Record.toEntries(config.lanes),
    Array.filterMap(([name, lane]) => {
      if ((lane.source !== 'release' && lane.source !== 'dispatch') || !carries(target, name, lane)) {
        return Result.failVoid;
      }

      return Result.succeed(npmLane(config, target, name, lane));
    }),
    Array.sort(
      Order.mapInput(String.Order, (lane: NpmLane) => {
        return lane.name;
      }),
    ),
  );
};

/**
 * A lane's intended release once the run is done: the last version the run settles in it, else the newest that
 * succeeded there.
 */
const effectiveIntended = (observed: ObservedNpmTarget, lane: NpmLane, settled: readonly LaneSettled[]) => {
  const ours = Array.filter(settled, (entry) => {
    return entry.lane === lane.name && entry.workspace === observed.workspace;
  });

  return Option.orElse(
    Option.map(Array.last(ours), (entry) => {
      return entry.version;
    }),
    () => {
      return intendedVersion(observed.deployments, lane.history);
    },
  );
};

/**
 * A deployment of a version of a target to one of its lanes, replacing the lane's intended release where it has one.
 */
const laneDeploy = (target: NpmTarget, lane: NpmLane, version: string, from: Option.Option<string>): LaneDeploy => {
  const deploy: LaneDeploy = {
    distTag: lane.distTag,
    lane: lane.name,
    prerelease: Option.isSome(preTagOf(version)),
    tag: releaseTag(target, version),
    version,
    workspace: target.workspace,
  };

  return Option.match(from, {
    onNone: Function.constant(deploy),
    onSome: (intended) => {
      return {
        ...deploy,
        from: intended,
      };
    },
  });
};

/**
 * How many `after` links lead from a lane to the head of its chain.
 */
const chainDepth = (config: ReleaseConfig, lane: Lane): number => {
  const previous = Option.flatMap(Option.fromUndefinedOr(lane.after), (after) => {
    return Record.get(config.lanes, after);
  });

  return Option.match(previous, {
    onNone: Function.constant(0),
    onSome: (previous) => {
      return 1 + chainDepth(config, previous);
    },
  });
};

/**
 * What promoting along a target's `after` chains makes: deployments of lanes without approval, made in the run, and
 * Deployments awaiting a manual run's sign-off for lanes with it.
 */
export interface Promotions {
  readonly deploys: readonly LaneDeploy[];
  readonly signOffs: readonly LaneDeploy[];
}

/**
 * The promotion of a target into one lane of a chain: the intended release of the lane before it, where no Deployment
 * of that version in the lane is finished (whatever became of it; an open one is a promotion still to finish), it is
 * newer than the lane's own intended release and the registry has published it. Without approval it is deployed in
 * the run, and settles there for the lanes after it; with approval it awaits a manual run's sign-off, listed on every
 * run until it is given.
 */
const promoteInto = (observed: ObservedNpmTarget, target: NpmTarget, lanes: readonly NpmLane[]) => {
  return (sofar: Promotions & { readonly settled: readonly LaneSettled[] }, lane: NpmLane) => {
    const previous = Array.findFirst(lanes, (candidate) => {
      return candidate.name === lane.lane.after;
    });

    const candidate = Option.flatMap(previous, (found) => {
      return effectiveIntended(observed, found, sofar.settled);
    });

    const intended = effectiveIntended(observed, lane, sofar.settled);

    const promotable = Option.filter(candidate, (version) => {
      const newer = Option.match(intended, {
        onNone: Function.constTrue,
        onSome: (current) => {
          return VersionOrder(version, current) > 0;
        },
      });

      return newer && Array.contains(observed.published, version) && !finishedIn(observed.deployments, lane.history, version);
    });

    return Option.match(promotable, {
      onNone: Function.constant(sofar),
      onSome: (version) => {
        const deploy = laneDeploy(target, lane, version, intended);

        if (lane.lane.approval) {
          return {
            ...sofar,
            signOffs: Array.append(sofar.signOffs, deploy),
          };
        }

        return {
          deploys: Array.append(sofar.deploys, deploy),
          settled: Array.append(sofar.settled, deploy),
          signOffs: sofar.signOffs,
        };
      },
    });
  };
};

/**
 * The promotions of an observed npm target along its `after` chains ({@link promoteInto}), lane by lane from the head
 * of each chain, given the versions the run settles before.
 */
export const promotions = (config: ReleaseConfig, observed: ObservedNpmTarget, settled: readonly LaneSettled[]): Promotions => {
  return Option.match(npmTargetOf(config, observed.workspace), {
    onNone: () => {
      return {
        deploys: [],
        signOffs: [],
      };
    },
    onSome: (target) => {
      const lanes = npmLanes(config, target);

      const chained = pipe(
        lanes,
        Array.filter((lane) => {
          return lane.lane.source === 'release' && Predicate.isNotUndefined(lane.lane.after);
        }),
        Array.sort(
          Order.mapInput(Order.Number, (lane: NpmLane) => {
            return chainDepth(config, lane.lane);
          }),
        ),
      );

      const promoted = Array.reduce(
        chained,
        {
          deploys: [],
          settled,
          signOffs: [],
        },
        promoteInto(observed, target, lanes),
      );

      return {
        deploys: promoted.deploys,
        signOffs: promoted.signOffs,
      };
    },
  });
};

/**
 * What a run finds about its lanes' dist-tags: the drift it corrects, and the notices of lanes it leaves alone.
 */
export interface LaneDrift {
  readonly drift: readonly Drift[];
  readonly notices: readonly string[];
}

/**
 * The drift of one lane of a target: none where the dist-tag points at the intended release; a correction where it
 * points elsewhere or nowhere; only a notice where the lane has no intended release (yet the dist-tag points somewhere)
 * or the intended version left the registry, since release-kit never guesses.
 */
const driftOf = (observed: ObservedNpmTarget, lane: NpmLane): LaneDrift => {
  const current = Record.get(observed.distTags, lane.distTag);
  const label = `The \`${lane.name}\` lane of ${observed.workspace}`;
  const pointer = `\`${lane.distTag}\``;
  const fix = `deploy the release it should run with a manual run of the release workflow (\`target\` ${observed.workspace}, \`version\`, \`lane\` ${lane.name}) or \`release-kit deploy\``;

  return Option.match(intendedVersion(observed.deployments, lane.history), {
    onNone: () => {
      return {
        drift: [],
        notices: Option.match(current, {
          onNone: Function.constant([]),
          onSome: (version) => {
            return [`${label} has no intended release (no successful Deployment), so its dist-tag ${pointer} is left at ${version}: ${fix}.`];
          },
        }),
      };
    },
    onSome: (intended) => {
      if (!Array.contains(observed.published, intended)) {
        return {
          drift: [],
          notices: [`${label} intends ${intended}, which is no longer on the registry, so its dist-tag ${pointer} is left as it is: ${fix}.`],
        };
      }

      if (Option.contains(current, intended)) {
        return {
          drift: [],
          notices: [],
        };
      }

      const drift: Drift = {
        distTag: lane.distTag,
        intended,
        lane: lane.name,
        workspace: observed.workspace,
      };

      return {
        drift: [
          Option.match(current, {
            onNone: Function.constant(drift),
            onSome: (version) => {
              return {
                ...drift,
                current: version,
              };
            },
          }),
        ],
        notices: [],
      };
    },
  });
};

/**
 * The drift of every `release` and `dispatch` lane of an observed npm target ({@link driftOf}), in any direction,
 * except the lanes where the run settles a version itself.
 */
export const laneDrift = (config: ReleaseConfig, observed: ObservedNpmTarget, settled: readonly LaneSettled[]): LaneDrift => {
  const lanes = Option.match(npmTargetOf(config, observed.workspace), {
    onNone: Function.constant([]),
    onSome: (target) => {
      return npmLanes(config, target);
    },
  });

  const found = Array.map(
    Array.filter(lanes, (lane) => {
      return !Array.some(settled, (entry) => {
        return entry.lane === lane.name && entry.workspace === observed.workspace;
      });
    }),
    (lane) => {
      return driftOf(observed, lane);
    },
  );

  return {
    drift: Array.flatMap(found, (entry) => {
      return entry.drift;
    }),
    notices: Array.flatMap(found, (entry) => {
      return entry.notices;
    }),
  };
};

/**
 * A deployment a manual run or `release-kit deploy` asks for: a version of a target into a lane.
 */
export interface DeployRequest {
  readonly lane: string;
  readonly target: string;
  readonly version: string;
}

/**
 * The checks of a deploy request against the configuration and the observed state: the lane is declared and fed by
 * releases or manual runs, the target is one of the Project's npm targets and carries it, the registry has published
 * the version, the lane did not reject it, and (in a chain) it was once current on the lane before. The deployment it
 * makes, none where the lane already intends the version; the problems where it is refused.
 */
export const checkDeploy = (config: ReleaseConfig, state: ObservedState, request: DeployRequest): Result.Result<Option.Option<LaneDeploy>, readonly string[]> => {
  const label = `${request.target} ${request.version}`;
  const declared = Record.get(config.lanes, request.lane);

  if (Option.isNone(declared)) {
    return Result.fail([`\`lane\` names \`${request.lane}\`, which ${config.name} does not declare`]);
  }

  if (declared.value.source !== 'release' && declared.value.source !== 'dispatch') {
    return Result.fail([`\`lane\` names \`${request.lane}\`, a snapshot lane, which receives only its own snapshot releases`]);
  }

  const target = Option.filter(npmTargetOf(config, request.target), (found) => {
    return carries(found, request.lane, declared.value);
  });

  const observed = Array.findFirst(state.targets, (candidate) => {
    return candidate.workspace === request.target;
  });

  if (Option.isNone(target) || Option.isNone(observed)) {
    return Result.fail([`\`target\` names \`${request.target}\`, which is no npm target of ${config.name} carrying the \`${request.lane}\` lane`]);
  }

  const lane = npmLane(config, target.value, request.lane, declared.value);
  const history = observed.value.deployments;

  const previousProblem = Option.match(Option.fromUndefinedOr(declared.value.after), {
    onNone: Function.constant([]),
    onSome: (after) => {
      const previous: LaneOfTarget = {
        environment: laneEnvironment(config.name, after),
        workspace: request.target,
      };

      return onceCurrent(history, previous, request.version) ? [] : [`${label} was never current on \`${after}\`, the lane \`${request.lane}\` follows, so it cannot skip that lane's approval`];
    },
  });

  const problems = [
    ...(Array.contains(observed.value.published, request.version) ? [] : [`${label} is not published on the registry, so it cannot be deployed`]),
    ...(rejectedIn(history, lane.history, request.version) ? [`${label} was rejected for \`${request.lane}\`, so it is never deployed there`] : []),
    ...previousProblem,
  ];

  if (Array.isReadonlyArrayNonEmpty(problems)) {
    return Result.fail(problems);
  }

  const intended = intendedVersion(history, lane.history);

  if (Option.contains(intended, request.version)) {
    return Result.succeed(Option.none());
  }

  return Result.succeed(Option.some(laneDeploy(target.value, lane, request.version, intended)));
};

/**
 * The deployment a manual run's `deploy` asks for ({@link checkDeploy}), none for any other run; never beside a
 * `reject` input.
 */
export const requestedDeploy = (config: ReleaseConfig, state: ObservedState, event: ReleaseEvent): Result.Result<Option.Option<LaneDeploy>, readonly string[]> => {
  if (event._tag !== 'dispatch' || Predicate.isUndefined(event.deploy)) {
    return Result.succeed(Option.none());
  }

  if (Predicate.isNotUndefined(event.reject)) {
    return Result.fail(['a manual run either records a rejection (`reject`) or deploys (`target`, `version`, `lane`), not both']);
  }

  return checkDeploy(config, state, {
    lane: event.deploy.lane,
    target: event.deploy.version.workspace,
    version: event.deploy.version.version,
  });
};

/**
 * The problems of the event that started a run: no lane accepts it ({@link acceptingLanes}), or the manual run's
 * deploy inputs are refused ({@link requestedDeploy}). None where the run may plan.
 */
export const eventProblems = (config: ReleaseConfig, state: ObservedState, event: ReleaseEvent): readonly string[] => {
  if (Array.isReadonlyArrayEmpty(acceptingLanes(config, event, state.defaultBranch))) {
    return [`no lane of ${config.name} accepts ${describeEvent(event)}`];
  }

  return Result.match(requestedDeploy(config, state, event), {
    onFailure: Function.identity,
    onSuccess: Function.constant([]),
  });
};

/**
 * How a problem names an event.
 */
const describeEvent = (event: ReleaseEvent) => {
  return ReleaseEventSchema.match(event, {
    dispatch: ({ branch, deploy }) => {
      return Option.match(Option.fromUndefinedOr(deploy), {
        onNone: () => {
          return `a manual run on \`${branch}\``;
        },
        onSome: ({ lane }) => {
          return `a manual run deploying to \`${lane}\``;
        },
      });
    },
    pull_request: ({ number }) => {
      return `pull request #${number}`;
    },
    push: ({ branch }) => {
      return `a push to \`${branch}\``;
    },
  });
};
