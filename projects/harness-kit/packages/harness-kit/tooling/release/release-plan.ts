import { Array, Schema } from 'effect';

/**
 * The release plan `changeset status --output` writes, reduced to the name of each release.
 */
const ReleasePlanSchema = Schema.Struct({
  releases: Schema.Array(
    Schema.Struct({
      name: Schema.String,
    }),
  ),
});

/**
 * Reads the release plan `changeset status --output` writes: the releases Changesets would make, which leave out every
 * workspace it never versions (one without a `version`, a private one while `privatePackages.version` is off).
 */
export const decodeReleasePlan = Schema.decodeEffect(Schema.fromJsonString(ReleasePlanSchema));

/**
 * Whether `changeset version` would release anything: a changeset that names only a workspace Changesets never versions
 * leaves the plan without a release, so it is not pending, however long its file stays in `.changeset/`.
 */
export const hasPendingRelease = (plan: typeof ReleasePlanSchema.Type): boolean => {
  return Array.isReadonlyArrayNonEmpty(plan.releases);
};
