import { Schema } from 'effect';

/**
 * A ref an environment accepts deployments from: a branch or a tag name pattern (`*` for any text but `/`), as GitHub's
 * deployment branch policies hold it.
 */
export const RefPolicySchema = Schema.Struct({
  name: Schema.NonEmptyString,
  type: Schema.Literals(['branch', 'tag']),
});

/**
 * A ref policy.
 */
export type RefPolicy = typeof RefPolicySchema.Type;

/**
 * A ref policy as GitHub stores it, with the id that deletes it.
 */
export const StoredRefPolicySchema = Schema.Struct({
  ...RefPolicySchema.fields,
  id: Schema.Int,
});

/**
 * A stored ref policy.
 */
export type StoredRefPolicy = typeof StoredRefPolicySchema.Type;

/**
 * A person or team that reviews the jobs naming an environment, by GitHub's id.
 */
export const ReviewerSchema = Schema.Struct({
  id: Schema.Int,
  type: Schema.Literals(['Team', 'User']),
});

/**
 * A reviewer.
 */
export type Reviewer = typeof ReviewerSchema.Type;

/**
 * Which refs an environment accepts: any ref, the protected branches only, or the refs of its custom policies.
 */
export const RefModeSchema = Schema.Literals(['any', 'custom', 'protected']);

/**
 * A ref mode.
 */
export type RefMode = typeof RefModeSchema.Type;

/**
 * A GitHub environment of the repository: its name, its required reviewers and whether they may approve their own
 * runs, the minutes it holds a job before it runs, which refs it accepts, and its custom ref policies (none unless the
 * mode is `custom`).
 */
export const EnvironmentSchema = Schema.Struct({
  name: Schema.NonEmptyString,
  preventSelfReview: Schema.Boolean,
  refMode: RefModeSchema,
  refs: Schema.Array(StoredRefPolicySchema),
  reviewers: Schema.Array(ReviewerSchema),
  waitTimer: Schema.Int,
});

/**
 * An environment.
 */
export type Environment = typeof EnvironmentSchema.Type;

/**
 * What creating or updating an environment sends (`PUT /environments/{name}`): its reviewers, whether it accepts only
 * the refs of its custom policies (`custom`) or any ref (`any`), and the rules `setup` does not manage, sent back as
 * they are since the API's description does not say that a field left out keeps its value.
 */
export interface EnvironmentProtection {
  readonly preventSelfReview: boolean;
  readonly refMode: Exclude<RefMode, 'protected'>;
  readonly reviewers: readonly Reviewer[];
  readonly waitTimer: number;
}

/**
 * How GitHub Pages builds the repository's site: by a GitHub Actions workflow (`workflow`), which a Pages target's
 * `actions/deploy-pages` needs, or from a branch (`legacy`).
 */
export const PagesSourceSchema = Schema.Literals(['legacy', 'workflow']);

/**
 * A GitHub Pages site's source.
 */
export type PagesSource = typeof PagesSourceSchema.Type;

/**
 * Who can see the repository, which decides whether its environments can have required reviewers off GitHub
 * Enterprise (public repositories only).
 */
export const VisibilitySchema = Schema.Literals(['internal', 'private', 'public']);

/**
 * A repository's visibility.
 */
export type Visibility = typeof VisibilitySchema.Type;
