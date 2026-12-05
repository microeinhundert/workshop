import { Schema } from 'effect';

/**
 * Reads the release plan `changeset status --output` writes: the releases Changesets would make, which leave out every
 * workspace it never versions (one without a `version`, a private one while `privatePackages.version` is off).
 */
export const decodeReleasePlan = Schema.decodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      releases: Schema.Array(
        Schema.Struct({
          name: Schema.String,
        }),
      ),
    }),
  ),
);

/**
 * Whether `changeset version` would release anything: a changeset that names only a workspace Changesets never versions
 * leaves the plan without a release, so it is not pending, however long its file stays in `.changeset/`.
 */
export const hasPendingRelease = (plan: { readonly releases: readonly unknown[] }): boolean => {
  return plan.releases.length > 0;
};
