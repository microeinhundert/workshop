import { Array, Function, Schema } from 'effect';

import { type ReleaseConfig, TargetSchema } from '#src/features/config/model/release-config.ts';
import type { ObservedState } from '#src/features/observe/model/observed-state.ts';

/**
 * The kind of a target, `npm` or `pages`, each one a member of `TargetSchema` declares.
 */
const TargetKindSchema = Schema.Union(
  Array.map(TargetSchema.members, (member) => {
    return member.fields.kind;
  }),
);

/**
 * One release a run will make: a target, by its workspace's package name and its kind, at one version.
 */
const PlannedReleaseSchema = Schema.Struct({
  kind: TargetKindSchema,
  version: Schema.NonEmptyString,
  workspace: Schema.NonEmptyString,
});

/**
 * The releases one run of a Project will make, derived from its configuration and observed state and never stored: the
 * `plan` job's JSON output, which every later stage re-plans its own slice of from fresh state.
 */
export const ReleasePlanSchema = Schema.Struct({
  project: Schema.NonEmptyString,
  releases: Schema.Array(PlannedReleaseSchema),
});

/**
 * A release plan.
 */
export type ReleasePlan = typeof ReleasePlanSchema.Type;

/**
 * The release plan of a Project for the state observed: pure, so that it is tested as a table. With nothing observed
 * there is nothing to release.
 */
export const planReleases = (config: ReleaseConfig, _state: ObservedState): ReleasePlan => {
  return {
    project: config.name,
    releases: [],
  };
};

/**
 * A release plan as the job summary shows it, in Markdown.
 */
export const planSummary = (plan: ReleasePlan) => {
  const body = Array.match(plan.releases, {
    onEmpty: Function.constant('Nothing to release.'),
    onNonEmpty: (releases) => {
      return Array.join(
        Array.map(releases, (release) => {
          return `- ${release.workspace} ${release.version} (${release.kind})`;
        }),
        '\n',
      );
    },
  });

  return `## Release plan of ${plan.project}\n\n${body}\n`;
};
