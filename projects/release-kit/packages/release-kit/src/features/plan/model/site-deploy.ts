import { Schema } from 'effect';

import { LaneNameSchema } from '#src/features/config/model/release-config.ts';

/**
 * A deployment of a released Pages site to a lane from its GitHub Release's site build: its
 * workspace, version, tag and lane, whether it is a prerelease, whether it awaits a manual
 * run's sign-off (a lane with approval, where environment reviewers are not available) rather
 * than deploying now, and the lane's intended release it replaces, where the lane had one.
 */
export const SiteDeploySchema = Schema.Struct({
  from: Schema.NonEmptyString.pipe(Schema.optionalKey),
  lane: LaneNameSchema,
  prerelease: Schema.Boolean,
  signOff: Schema.Boolean,
  tag: Schema.NonEmptyString,
  version: Schema.NonEmptyString,
  workspace: Schema.NonEmptyString,
});

/**
 * A site deploy.
 */
export type SiteDeploy = typeof SiteDeploySchema.Type;
