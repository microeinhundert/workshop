import { withFixLine } from '@microeinhundert/kit-foundation';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A request to GitHub's REST API failed: the network, a permission the workflow token lacks, or an answer release-kit
 * cannot read.
 */
export class GitHubRequestFailed extends Schema.TaggedError<
  GitHubRequestFailed,
  {
    readonly brand: unique symbol;
  }
>()('GitHubRequestFailed', {
  fix: Schema.NonEmptyString,
  message: Schema.NonEmptyString,
}) {
  /**
   * What the command line prints: what failed, then the fix.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this);
  }
}

/**
 * GitHub did not answer now: the network, a server error, 429 or a spent rate limit. Transient: the live layer retries
 * the request on a bounded schedule, and once the tries are spent it fails as `GitHubRequestFailed`.
 */
export class GitHubUnavailable extends Schema.TaggedError<
  GitHubUnavailable,
  {
    readonly brand: unique symbol;
  }
>()('GitHubUnavailable', {
  message: Schema.NonEmptyString,
}) {
  /**
   * What the command line prints, should it ever pass the retries: what failed.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * GitHub began its answer but broke it off or did not finish it in time. Not tried again: the live layer fails it at
 * once as `GitHubRequestFailed`, whose fix is a rerun.
 */
export class GitHubAnswerBroken extends Schema.TaggedError<
  GitHubAnswerBroken,
  {
    readonly brand: unique symbol;
  }
>()('GitHubAnswerBroken', {
  message: Schema.NonEmptyString,
}) {
  /**
   * What the command line prints, should it ever pass the live layer: what failed.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * Creating a tag found it already there, made by another run between the probe and the write; the step reads it
 * again and compares.
 */
export class TagAlreadyExists extends Schema.TaggedError<
  TagAlreadyExists,
  {
    readonly brand: unique symbol;
  }
>()('TagAlreadyExists', {
  tag: Schema.NonEmptyString,
}) {
  /**
   * What the command line prints, should a step ever let it through: the tag.
   */
  override get [CliError.userMessage]() {
    return `The tag ${this.tag} already exists.`;
  }
}

/**
 * Uploading a release asset found one of the same name on the release, uploaded by an earlier attempt.
 */
export class AssetAlreadyExists extends Schema.TaggedError<
  AssetAlreadyExists,
  {
    readonly brand: unique symbol;
  }
>()('AssetAlreadyExists', {
  asset: Schema.NonEmptyString,
}) {
  /**
   * What the command line prints, should a step ever let it through: the asset.
   */
  override get [CliError.userMessage]() {
    return `The release asset ${this.asset} already exists.`;
  }
}
