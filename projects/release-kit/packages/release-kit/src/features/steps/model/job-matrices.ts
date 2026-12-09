import { Array, Order, pipe, Predicate, Schema, Struct } from 'effect';

import type { ReleasePlan } from '#src/features/plan/model/release-plan.ts';

/**
 * One entry of a job matrix: a target (its workspace's package name) and a lane.
 */
export const MatrixEntrySchema = Schema.Struct({
  lane: Schema.NonEmptyString,
  target: Schema.NonEmptyString,
});

/**
 * A matrix entry.
 */
export type MatrixEntry = typeof MatrixEntrySchema.Type;

/**
 * What the plan job hands the later jobs of the reusable workflow: the target × lane entries the publish jobs run for
 * (the plan's releases), those the deploy jobs run for (the releases, the versions made before and the lane moves, a
 * Pages site awaiting its sign-off included), and whether the run releases anything, npm package or Pages site, which starts the build and release jobs. An empty
 * matrix skips its job.
 */
export interface JobMatrices {
  readonly deploy: readonly MatrixEntry[];
  /**
   * The entries the `pages` jobs run for: the plan's site deployments that await no sign-off. A site awaiting one is
   * recorded by the deploy job, so that no leg enters the `github-pages` environment without deploying a site.
   */
  readonly pages: readonly MatrixEntry[];
  readonly publish: readonly MatrixEntry[];
  readonly releases: boolean;
}

/**
 * What every list of a plan holds: a workspace and a lane.
 */
interface InLane {
  readonly lane: string;
  readonly workspace: string;
}

/**
 * Matrix entries in a stable order: by target, then by lane.
 */
const ENTRY_ORDER = Order.combine(
  Order.mapInput(Order.String, ({ target }: MatrixEntry) => {
    return target;
  }),
  Order.mapInput(Order.String, ({ lane }: MatrixEntry) => {
    return lane;
  }),
);

/**
 * The distinct target × lane entries of a plan's lists, each once, in {@link ENTRY_ORDER}.
 */
const entriesOf = (lists: readonly (readonly InLane[])[]) => {
  return pipe(
    Array.flatten(lists),
    Array.map(({ lane, workspace }): MatrixEntry => {
      return {
        lane,
        target: workspace,
      };
    }),
    Array.dedupeWith((left, right) => {
      return left.lane === right.lane && left.target === right.target;
    }),
    Array.sort(ENTRY_ORDER),
  );
};

/**
 * The matrices of a plan ({@link JobMatrices}).
 */
export const jobMatrices = (plan: ReleasePlan): JobMatrices => {
  const siteSignOffs = Array.filter(plan.siteDeploys, Struct.get('signOff'));
  const siteDeploys = Array.filter(plan.siteDeploys, Predicate.not(Struct.get('signOff')));

  return {
    deploy: entriesOf([plan.releases, plan.awaitingApproval, plan.approved, plan.superseded, plan.rejected, plan.deploys, plan.signOffs, plan.drift, siteSignOffs]),
    pages: entriesOf([siteDeploys]),
    publish: entriesOf([plan.releases]),
    releases: Array.isReadonlyArrayNonEmpty(plan.releases) || Array.isReadonlyArrayNonEmpty(plan.siteReleases),
  };
};
