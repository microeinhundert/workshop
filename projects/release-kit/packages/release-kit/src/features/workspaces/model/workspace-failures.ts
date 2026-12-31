import { withFixLine } from '@microeinhundert/kit-foundation';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * The fields every failure of reading a target's workspace carries: what is wrong and the step that clears it.
 */
const WORKSPACE_FAILURE_FIELDS = {
  fix: Schema.NonEmptyString,
  message: Schema.NonEmptyString,
};

/**
 * A target names a workspace the repository does not have, or the repository's manifests cannot be read.
 */
export class WorkspaceNotFound extends Schema.TaggedError<
  WorkspaceNotFound,
  {
    readonly brand: unique symbol;
  }
>()('WorkspaceNotFound', WORKSPACE_FAILURE_FIELDS) {
  /**
   * What the command line prints for this failure: what is wrong, then its `Fix:` line.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this);
  }
}

/**
 * An npm target's manifest names no `repository.url`, which trusted publishing and provenance need.
 */
export class RepositoryUnnamed extends Schema.TaggedError<
  RepositoryUnnamed,
  {
    readonly brand: unique symbol;
  }
>()('RepositoryUnnamed', WORKSPACE_FAILURE_FIELDS) {
  /**
   * What the command line prints for this failure: what is wrong, then its `Fix:` line.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this);
  }
}

/**
 * A target names a script to build a release file or its site with that the workspace's manifest does not have.
 */
export class BuildScriptMissing extends Schema.TaggedError<
  BuildScriptMissing,
  {
    readonly brand: unique symbol;
  }
>()('BuildScriptMissing', WORKSPACE_FAILURE_FIELDS) {
  /**
   * What the command line prints for this failure: what is wrong, then its `Fix:` line.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this);
  }
}

/**
 * An npm target's manifest names another repository than the one release-kit releases from.
 */
export class RepositoryMismatch extends Schema.TaggedError<
  RepositoryMismatch,
  {
    readonly brand: unique symbol;
  }
>()('RepositoryMismatch', WORKSPACE_FAILURE_FIELDS) {
  /**
   * What the command line prints for this failure: what is wrong, then its `Fix:` line.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this);
  }
}

/**
 * A workspace's `CHANGELOG.md` exists but cannot be read, so its GitHub Release has no body.
 */
export class ChangelogUnreadable extends Schema.TaggedError<
  ChangelogUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('ChangelogUnreadable', WORKSPACE_FAILURE_FIELDS) {
  /**
   * What the command line prints for this failure: what is wrong, then its `Fix:` line.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this);
  }
}
