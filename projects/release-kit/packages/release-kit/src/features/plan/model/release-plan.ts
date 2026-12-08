import { Array, Data, Function, Option, pipe, Predicate, Record, Result, Schema, String, Struct } from 'effect';

import { LaneNameSchema, type NpmTargetSchema, type ReleaseConfig, TargetSchema } from '#src/features/config/model/release-config.ts';
import type { ObservedNpmTarget, ObservedState } from '#src/features/observe/model/observed-state.ts';
import type { ReleaseEvent } from '#src/features/plan/model/release-event.ts';
import { NPM_RELEASE_STEPS, StepSchema } from '#src/features/steps/model/step.ts';
import { type RegistryVersion, tarballName } from '#src/shared/model/npm-records.ts';

/**
 * The npm target of a configuration, by its kind.
 */
type NpmTarget = typeof NpmTargetSchema.Type;

/**
 * The kind of a target, `npm` or `pages`, each one a member of `TargetSchema` declares.
 */
const TargetKindSchema = Schema.Union(
  Array.map(TargetSchema.members, (member) => {
    return member.fields.kind;
  }),
);

/**
 * One release a run will make: a target, by its workspace's package name and its kind, at one version, released from
 * one commit under one tag into one lane (under the dist-tag that carries the lane), through the given steps.
 */
const PlannedReleaseSchema = Schema.Struct({
  commit: Schema.NonEmptyString,
  distTag: Schema.NonEmptyString,
  kind: TargetKindSchema,
  lane: LaneNameSchema,
  prerelease: Schema.Boolean,
  steps: Schema.Array(StepSchema),
  tag: Schema.NonEmptyString,
  version: Schema.NonEmptyString,
  workspace: Schema.NonEmptyString,
});

/**
 * A planned release.
 */
export type PlannedRelease = typeof PlannedReleaseSchema.Type;

/**
 * A version staged on the registry, tagged and drafted, that waits for a person's approval.
 */
const AwaitingApprovalSchema = Schema.Struct({
  tag: Schema.NonEmptyString,
  version: Schema.NonEmptyString,
  workspace: Schema.NonEmptyString,
});

/**
 * A version awaiting approval.
 */
export type AwaitingApproval = typeof AwaitingApprovalSchema.Type;

/**
 * The releases one run of a Project will make, derived from its configuration, observed state and event and never
 * stored: the `plan` job's JSON output, which every later stage re-plans its own slice of from fresh state. Beside
 * the releases, the versions awaiting approval and the notices a person should read.
 */
export const ReleasePlanSchema = Schema.Struct({
  awaitingApproval: Schema.Array(AwaitingApprovalSchema),
  notices: Schema.Array(Schema.String),
  project: Schema.NonEmptyString,
  releases: Schema.Array(PlannedReleaseSchema),
});

/**
 * A release plan.
 */
export type ReleasePlan = typeof ReleasePlanSchema.Type;

/**
 * The plan of a Project that releases nothing.
 */
export const emptyPlan = (config: ReleaseConfig): ReleasePlan => {
  return {
    awaitingApproval: [],
    notices: [],
    project: config.name,
    releases: [],
  };
};

/**
 * The dist-tag a lane is carried under when the target names none for it: `latest` for `prod`, else the lane's name.
 */
const defaultDistTag = (lane: string) => {
  if (lane !== 'prod') {
    return lane;
  }

  return 'latest';
};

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
 * The lanes that receive a target's versions first: `release` lanes that start an `after` chain and that the target
 * carries, by name.
 */
const firstReleaseLanes = (config: ReleaseConfig, target: NpmTarget) => {
  return pipe(
    Record.toEntries(config.lanes),
    Array.filterMap(([name, lane]) => {
      if (lane.source !== 'release' || !Predicate.isUndefined(lane.after)) {
        return Result.failVoid;
      }

      if (!carries(target, name)) {
        return Result.failVoid;
      }

      return Result.succeed(name);
    }),
    Array.sort(String.Order),
  );
};

/**
 * The lane an npm target's versions are staged into, the first of {@link firstReleaseLanes}, with the dist-tag that
 * carries it (the target's `distTags` entry, else {@link defaultDistTag}).
 */
const releaseLane = (config: ReleaseConfig, target: NpmTarget) => {
  return Option.map(Array.head(firstReleaseLanes(config, target)), (lane) => {
    const distTag = pipe(
      Option.fromUndefinedOr(target.distTags),
      Option.flatMap(Record.get(lane)),
      Option.getOrElse(() => {
        return defaultDistTag(lane);
      }),
    );

    return {
      distTag,
      lane,
    };
  });
};

/**
 * What the plan does about one observed npm target: release it, list it as awaiting approval, note why it is never
 * staged again, or nothing.
 */
type TargetDecision = Data.TaggedEnum<{
  readonly AwaitingApproval: {
    readonly [Key in never]: never;
  };
  readonly Done: {
    readonly [Key in never]: never;
  };
  readonly Notice: {
    readonly notice: string;
  };
  readonly Release: {
    readonly [Key in never]: never;
  };
}>;

/**
 * Builds and matches target decisions.
 */
const TargetDecision = Data.taggedEnum<TargetDecision>();

/**
 * Whether the GitHub Releases on an npm target's tag carry its tarball.
 */
const tarballAttached = (observed: ObservedNpmTarget) => {
  const asset = tarballName(observed.workspace, observed.version);

  return Array.some(observed.releases, (release) => {
    return Array.some(release.assets, (candidate) => {
      return candidate.name === asset;
    });
  });
};

/**
 * The decision for an npm target whose version is on the registry: released as far as staging goes once it is tagged
 * and its GitHub Release carries the tarball, awaiting approval while it is only staged; otherwise released, its steps'
 * probes skipping what a cut-off run already made.
 */
const decideRegistered = (observed: ObservedNpmTarget, registry: RegistryVersion) => {
  if (Option.isNone(observed.tag.commit) || !tarballAttached(observed)) {
    return TargetDecision.Release();
  }

  if (registry.status !== 'staged') {
    return TargetDecision.Done();
  }

  return TargetDecision.AwaitingApproval();
};

/**
 * The decision for an observed npm target. A version with a recorded rejection, or tagged while the registry lacks it
 * (npm freed it on rejection), is never staged again; one the registry lacks otherwise is released; one on the
 * registry is decided by {@link decideRegistered}.
 */
const decide = (observed: ObservedNpmTarget): TargetDecision => {
  const label = `${observed.workspace} ${observed.version}`;

  if (observed.rejected) {
    return TargetDecision.Notice({
      notice: `${label} was rejected, so it is never staged again.`,
    });
  }

  return Option.match(observed.registry, {
    onNone: () => {
      if (Option.isSome(observed.tag.commit)) {
        return TargetDecision.Notice({
          notice: `${label} is tagged but not on the registry: it was rejected on npm, so it is never staged again.`,
        });
      }

      return TargetDecision.Release();
    },
    onSome: (registry) => {
      return decideRegistered(observed, registry);
    },
  });
};

/**
 * The release of an observed npm target into its lane, from the run's commit, through every step of an npm release.
 */
const plannedRelease = (state: ObservedState, observed: ObservedNpmTarget, lane: { readonly distTag: string; readonly lane: string }): PlannedRelease => {
  return {
    commit: state.commit,
    distTag: lane.distTag,
    kind: 'npm',
    lane: lane.lane,
    prerelease: String.includes(observed.version, '-'),
    steps: NPM_RELEASE_STEPS,
    tag: observed.tag.name,
    version: observed.version,
    workspace: observed.workspace,
  };
};

/**
 * The release lane of the configuration's npm target for an observed one.
 */
const observedLane = (config: ReleaseConfig, observed: ObservedNpmTarget) => {
  const target = Array.findFirst(config.targets, (candidate): candidate is NpmTarget => {
    return candidate.kind === 'npm' && candidate.workspace === observed.workspace;
  });

  return Option.flatMap(target, (found) => {
    return releaseLane(config, found);
  });
};

/**
 * An observed npm target's version as the plan lists it awaiting approval.
 */
const awaitingEntry = (observed: ObservedNpmTarget): AwaitingApproval => {
  return {
    tag: observed.tag.name,
    version: observed.version,
    workspace: observed.workspace,
  };
};

/**
 * Adds what the plan does about one observed npm target to the plan so far.
 */
const planTarget = (config: ReleaseConfig, state: ObservedState) => {
  return (plan: ReleasePlan, observed: ObservedNpmTarget): ReleasePlan => {
    return Option.match(observedLane(config, observed), {
      onNone: Function.constant(plan),
      onSome: (lane) => {
        return TargetDecision.$match(decide(observed), {
          AwaitingApproval: () => {
            return Struct.assign(plan, {
              awaitingApproval: Array.append(plan.awaitingApproval, awaitingEntry(observed)),
            });
          },
          Done: Function.constant(plan),
          Notice: ({ notice }) => {
            return Struct.assign(plan, {
              notices: Array.append(plan.notices, notice),
            });
          },
          Release: () => {
            return Struct.assign(plan, {
              releases: Array.append(plan.releases, plannedRelease(state, observed, lane)),
            });
          },
        });
      },
    });
  };
};

/**
 * The release plan of a Project for the state observed and the event that started the run: pure, so that it is tested
 * as a table. A push to the default branch stages each npm target's untagged manifest version into its release lane;
 * any other event releases nothing yet.
 */
export const planReleases = (config: ReleaseConfig, state: ObservedState, event: ReleaseEvent): ReleasePlan => {
  if (event.branch !== state.defaultBranch) {
    return emptyPlan(config);
  }

  return Array.reduce(state.targets, emptyPlan(config), planTarget(config, state));
};

/**
 * A titled section of the summary listing the given lines, none where there are none.
 */
const section = (title: string, lines: readonly string[]) => {
  return Array.match(lines, {
    onEmpty: Function.constant(''),
    onNonEmpty: (items) => {
      return `\n### ${title}\n\n${Array.join(items, '\n')}\n`;
    },
  });
};

/**
 * Prefixes a line as a Markdown list item.
 */
const item = (line: string) => {
  return `- ${line}`;
};

/**
 * A planned release as the summary lists it.
 */
const releaseItem = (release: PlannedRelease) => {
  return item(`${release.workspace} ${release.version} (${release.kind}) into ${release.lane} under \`${release.distTag}\``);
};

/**
 * A release plan as the job summary shows it, in Markdown.
 */
export const planSummary = (plan: ReleasePlan) => {
  const body = Array.match(plan.releases, {
    onEmpty: Function.constant('Nothing to release.'),
    onNonEmpty: (releases) => {
      return Array.join(Array.map(releases, releaseItem), '\n');
    },
  });

  const awaiting = Array.map(plan.awaitingApproval, (waiting) => {
    return item(`${waiting.workspace} ${waiting.version} (${waiting.tag})`);
  });

  return `## Release plan of ${plan.project}\n\n${body}\n${section('Awaiting approval', awaiting)}${section('Notices', Array.map(plan.notices, item))}`;
};
