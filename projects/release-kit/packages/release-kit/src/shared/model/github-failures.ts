import { withFixLine } from '@microeinhundert/kit-foundation';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * GitHub refused a request for a permission the token lacks: 403, or 404 (GitHub hides what a token may not see). A
 * read that may stay unread (the settings check, the Deployments of `status`) recovers from this reason alone.
 */
export class GitHubRefused extends Schema.TaggedError<
  GitHubRefused,
  {
    readonly brand: unique symbol;
  }
>()('GitHubRefused', {
  status: Schema.Finite,
}) {}

/**
 * GitHub refused a request with a status that is no missing permission (401, 422, and so on): something a person
 * corrects, and never left unread.
 */
export class GitHubRejected extends Schema.TaggedError<
  GitHubRejected,
  {
    readonly brand: unique symbol;
  }
>()('GitHubRejected', {
  status: Schema.Finite,
}) {}

/**
 * GitHub did not answer in the end, after the retries (or at once, for a request sent once).
 */
export class GitHubUnanswered extends Schema.TaggedError<
  GitHubUnanswered,
  {
    readonly brand: unique symbol;
  }
>()('GitHubUnanswered', {}) {}

/**
 * GitHub began its answer and broke it off or did not finish it in time.
 */
export class GitHubBrokenOff extends Schema.TaggedError<
  GitHubBrokenOff,
  {
    readonly brand: unique symbol;
  }
>()('GitHubBrokenOff', {}) {}

/**
 * GitHub answered with something release-kit cannot read: a bug of release-kit, or of GitHub.
 */
export class GitHubUnreadable extends Schema.TaggedError<
  GitHubUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('GitHubUnreadable', {}) {}

/**
 * The repository's `owner/name` could not be told.
 */
export class GitHubRepositoryUnknown extends Schema.TaggedError<
  GitHubRepositoryUnknown,
  {
    readonly brand: unique symbol;
  }
>()('GitHubRepositoryUnknown', {}) {}

/**
 * What GitHub holds is not what the run needs: a release without its asset, a tag it refused as present and does not
 * list.
 */
export class GitHubNotAsExpected extends Schema.TaggedError<
  GitHubNotAsExpected,
  {
    readonly brand: unique symbol;
  }
>()('GitHubNotAsExpected', {}) {}

/**
 * A file the request reads or writes on the runner could not be used.
 */
export class GitHubFileFailed extends Schema.TaggedError<
  GitHubFileFailed,
  {
    readonly brand: unique symbol;
  }
>()('GitHubFileFailed', {}) {}

/**
 * What GitHub recorded of an upload is not what release-kit sent: another digest, another size or an asset that is not
 * whole.
 */
export class GitHubUploadAltered extends Schema.TaggedError<
  GitHubUploadAltered,
  {
    readonly brand: unique symbol;
  }
>()('GitHubUploadAltered', {}) {}

/**
 * A request to GitHub's REST API failed: the network, a permission the workflow token lacks, or an answer release-kit
 * cannot read; its `reason` says which.
 */
export class GitHubRequestFailed extends Schema.TaggedError<
  GitHubRequestFailed,
  {
    readonly brand: unique symbol;
  }
>()('GitHubRequestFailed', {
  fix: Schema.NonEmptyString,
  message: Schema.NonEmptyString,
  reason: Schema.Union([GitHubBrokenOff, GitHubFileFailed, GitHubNotAsExpected, GitHubRefused, GitHubRejected, GitHubRepositoryUnknown, GitHubUnanswered, GitHubUnreadable, GitHubUploadAltered]),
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
