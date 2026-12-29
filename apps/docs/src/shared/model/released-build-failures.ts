import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * The version npm's `latest` names for a package whose docs are deployed could not be told, or npm records no commit it
 * was published from: the deployment would describe a version nobody checked, so it stops.
 */
export class ReleasedVersionUnknown extends Schema.TaggedError<
  ReleasedVersionUnknown,
  {
    readonly brand: unique symbol;
  }
>()('ReleasedVersionUnknown', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the deployment stops: the message, which names the package, why and what to do.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The docs of a package could not be built from the commit its released version was published from: the commit could
 * not be fetched or checked out, its install failed, or its build did.
 */
export class ReleaseBuildFailed extends Schema.TaggedError<
  ReleaseBuildFailed,
  {
    readonly brand: unique symbol;
  }
>()('ReleaseBuildFailed', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the deployment stops: the message, which names the commit, the step and its output.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The list of the releases the online site describes could not be read: the site did not answer, answered without it
 * (a deployment from before the list) or with a list that could not be read.
 */
export class DeploymentUnreadable extends Schema.TaggedError<
  DeploymentUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('DeploymentUnreadable', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the check fails: the address, what it answered and what to do.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The deployed docs of a package describe another version than the one npm's `latest` names.
 */
export class DocsBehindRelease extends Schema.TaggedError<
  DocsBehindRelease,
  {
    readonly brand: unique symbol;
  }
>()('DocsBehindRelease', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the check fails: each package whose docs drifted, and how to bring them along.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
