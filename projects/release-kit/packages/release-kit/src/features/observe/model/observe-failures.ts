import { withFixLine } from '@microeinhundert/kit-foundation';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A versioned target's manifest has no `version`, so there is no release to observe.
 */
export class TargetUnversioned extends Schema.TaggedError<
  TargetUnversioned,
  {
    readonly brand: unique symbol;
  }
>()('TargetUnversioned', {
  fix: Schema.NonEmptyString,
  message: Schema.NonEmptyString,
}) {
  /**
   * What the command line prints: the target, then the fix.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this);
  }
}

/**
 * A version release-kit observed (a manifest's, the registry's, a dist-tag's or a Deployment's) is no semver version,
 * so it cannot be ordered against the others.
 */
export class VersionMalformed extends Schema.TaggedError<
  VersionMalformed,
  {
    readonly brand: unique symbol;
  }
>()('VersionMalformed', {
  fix: Schema.NonEmptyString,
  message: Schema.NonEmptyString,
}) {
  /**
   * What the command line prints: the version and where it was read, then the fix.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this);
  }
}
