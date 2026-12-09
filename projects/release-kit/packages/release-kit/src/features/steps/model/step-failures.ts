import { withFixLine } from '@microeinhundert/kit-foundation';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * The fields every step failure carries: what is wrong, naming both values where a write found another one, and the
 * step that clears it.
 */
const STEP_FAILURE_FIELDS = {
  fix: Schema.NonEmptyString,
  message: Schema.NonEmptyString,
};

/**
 * A site build whose downloaded bytes differ from the digest GitHub recorded at its upload: changed since, or broken
 * on the way. Actionable: release-kit never deploys it.
 */
export class SiteAssetAltered extends Schema.TaggedError<
  SiteAssetAltered,
  {
    readonly brand: unique symbol;
  }
>()('SiteAssetAltered', STEP_FAILURE_FIELDS) {
  /**
   * What the command line prints: the asset and both digests, then the fix.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this);
  }
}

/**
 * A Pages deployment of a version whose GitHub Release carries no site build: one released before release-kit built
 * Pages sites, or one whose release was never finished. Actionable: a rollback deploys a release's asset and never
 * rebuilds, so the version cannot be deployed.
 */
export class SiteAssetMissing extends Schema.TaggedError<
  SiteAssetMissing,
  {
    readonly brand: unique symbol;
  }
>()('SiteAssetMissing', STEP_FAILURE_FIELDS) {
  /**
   * What the command line prints: the version, then the fix.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this);
  }
}

/**
 * The release's tag already exists on another commit than the one the run releases. Final: a tag means "handled".
 */
export class TagConflict extends Schema.TaggedError<
  TagConflict,
  {
    readonly brand: unique symbol;
  }
>()('TagConflict', STEP_FAILURE_FIELDS) {
  /**
   * What the command line prints: both commits, then the fix.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this);
  }
}

/**
 * The registry holds the version from another commit than the one the run releases. Final: a version on npm is never
 * replaced.
 */
export class VersionConflict extends Schema.TaggedError<
  VersionConflict,
  {
    readonly brand: unique symbol;
  }
>()('VersionConflict', STEP_FAILURE_FIELDS) {
  /**
   * What the command line prints: both commits, then the fix.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this);
  }
}

/**
 * A GitHub Release on the tag differs from the one the run would create.
 */
export class ReleaseConflict extends Schema.TaggedError<
  ReleaseConflict,
  {
    readonly brand: unique symbol;
  }
>()('ReleaseConflict', STEP_FAILURE_FIELDS) {
  /**
   * What the command line prints: both values, then the fix.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this);
  }
}

/**
 * A planned release has no artifact from the build stage. Actionable: the build stage of the same run made none for it.
 */
export class ArtifactMissing extends Schema.TaggedError<
  ArtifactMissing,
  {
    readonly brand: unique symbol;
  }
>()('ArtifactMissing', STEP_FAILURE_FIELDS) {
  /**
   * What the command line prints: the release, then the fix.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this);
  }
}

/**
 * An artifact that is not what the release needs: its file's digest differs from the one its `artifact.json` names, its
 * `artifact.json` cannot be read, or it was built from another commit than the one the run releases. The publish and
 * release jobs refuse it, since a wrong artifact must never ship.
 */
export class ArtifactMismatch extends Schema.TaggedError<
  ArtifactMismatch,
  {
    readonly brand: unique symbol;
  }
>()('ArtifactMismatch', STEP_FAILURE_FIELDS) {
  /**
   * What the command line prints: what differs, then the fix.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this);
  }
}

/**
 * A job after the publish job found the version it acts on missing from the registry: the publish job did not stage
 * it.
 */
export class PublishMissing extends Schema.TaggedError<
  PublishMissing,
  {
    readonly brand: unique symbol;
  }
>()('PublishMissing', STEP_FAILURE_FIELDS) {
  /**
   * What the command line prints: the version, then the fix.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this);
  }
}
