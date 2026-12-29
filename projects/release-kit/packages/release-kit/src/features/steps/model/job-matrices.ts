import { Array, Function, Option, Order, pipe, Predicate, Schema, Struct } from 'effect';

import type { NpmTokenSecrets } from '#src/features/config/model/release-config.ts';
import { isToBeMade } from '#src/features/plan/model/files-plan.ts';
import type { ReleasePlan } from '#src/features/plan/model/release-plan.ts';

/**
 * One entry of a job matrix: a target (its workspace's package name) and a lane.
 */
const MatrixEntrySchema = Schema.Struct({
  lane: Schema.NonEmptyString,
  /**
   * The name of the repository secret holding the npm token of an npm target that
   * names one (`secrets.npmToken`); the jobs read `NPM_TOKEN` where it is absent.
   */
  secret: Schema.NonEmptyString.pipe(Schema.optionalKey),
  target: Schema.NonEmptyString,
});

/**
 * A matrix entry.
 */
export type MatrixEntry = typeof MatrixEntrySchema.Type;

/**
 * Encodes a job matrix as the JSON the plan job sets as its
 * output, which a job's `strategy.matrix.include` and `if` read.
 */
export const encodeMatrix = Schema.encodeEffect(Schema.fromJsonString(Schema.Array(MatrixEntrySchema)));

/**
 * What the plan job hands the later jobs of the reusable workflow: the target × lane entries the publish jobs
 * run for (the plan's releases), those the deploy jobs run for (the releases, the versions made before, the
 * files released, published or given up, and the lane moves, a Pages site awaiting its sign-off included, and
 * the version a manual run's `reject` input names, whose rejection the deploy job records), and whether the
 * run releases anything, npm package, Pages site or files, which starts the verify, build and release jobs. A
 * version of files whose draft lacks nothing the run makes ({@link isToBeMade}) starts none of them, so that
 * no failure there keeps its deploy leg from what it settles. An empty matrix skips its job.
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
  /**
   * The secret the release job reads its npm token from, to list the versions the publish jobs staged: the one a
   * releasing target names (every npm target of a Project names the same, `configProblems`); empty where none does,
   * which leaves `NPM_TOKEN`. The release job is one job for every target, so it holds one token.
   */
  readonly releaseSecret: string;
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
const entriesOf = (lists: readonly (readonly InLane[])[], secrets: NpmTokenSecrets) => {
  return pipe(
    Array.flatten(lists),
    Array.map(({ lane, workspace }): MatrixEntry => {
      const secret = secrets[workspace];

      if (Predicate.isUndefined(secret)) {
        return {
          lane,
          target: workspace,
        };
      }

      return {
        lane,
        secret,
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
 * The matrices of a plan ({@link JobMatrices}), each entry of a target naming a token secret carrying it. The version a
 * manual run's `reject` input names (`rejection`) gets a deploy entry even where the plan holds nothing of its target
 * and lane, since its rejection is yet to be recorded and so not in the plan.
 */
export const jobMatrices = (plan: ReleasePlan, secrets: NpmTokenSecrets, rejection: Option.Option<InLane>): JobMatrices => {
  const siteSignOffs = Array.filter(plan.siteDeploys, Struct.get('signOff'));
  const siteDeploys = Array.filter(plan.siteDeploys, Predicate.not(Struct.get('signOff')));

  const publish = entriesOf([plan.releases], secrets);

  const files = [plan.fileReleases, plan.filePublications, plan.rejectedFiles];

  return {
    deploy: entriesOf([plan.releases, plan.awaitingApproval, plan.approved, plan.superseded, plan.rejected, plan.deploys, plan.signOffs, plan.drift, siteSignOffs, ...files, Option.toArray(rejection)], secrets),
    pages: entriesOf([siteDeploys], secrets),
    publish,
    releases: Array.some([plan.releases, plan.siteReleases, Array.filter(plan.fileReleases, isToBeMade)], Array.isReadonlyArrayNonEmpty),
    releaseSecret: pipe(
      publish,
      Array.findFirst(({ secret }) => {
        return Option.fromNullishOr(secret);
      }),
      Option.getOrElse(Function.constant('')),
    ),
  };
};
