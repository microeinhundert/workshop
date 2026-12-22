import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * The comments of the checked files break a rule: each finding is printed above, as `file:line rule: what is wrong and
 * what to write`.
 */
export class CommentFindingsReported extends Schema.TaggedError<
  CommentFindingsReported,
  {
    readonly brand: unique symbol;
  }
>()('CommentFindingsReported', {
  count: Schema.Int,
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which counts the findings and names the next step.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A file or folder named for the check is not there, neither from the stage's folder nor from the repository's.
 */
export class CommentSourcesMissing extends Schema.TaggedError<
  CommentSourcesMissing,
  {
    readonly brand: unique symbol;
  }
>()('CommentSourcesMissing', {
  message: Schema.String,
  names: Schema.Array(Schema.String),
}) {
  /**
   * What a person reads when the command stops: the message, which names each one.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A file or folder named for the check lies outside the stage's folder.
 */
export class CommentSourcesOutside extends Schema.TaggedError<
  CommentSourcesOutside,
  {
    readonly brand: unique symbol;
  }
>()('CommentSourcesOutside', {
  message: Schema.String,
  names: Schema.Array(Schema.String),
}) {
  /**
   * What a person reads when the command stops: the message, which names each one.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A file the check would read stands behind a link in the source folders, so it may stand anywhere.
 */
export class CommentSourcesLinked extends Schema.TaggedError<
  CommentSourcesLinked,
  {
    readonly brand: unique symbol;
  }
>()('CommentSourcesLinked', {
  links: Schema.Array(Schema.String),
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names each link.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The fixer is asked to write without a file or folder to write to.
 */
export class CommentFilesUnnamed extends Schema.TaggedError<
  CommentFilesUnnamed,
  {
    readonly brand: unique symbol;
  }
>()('CommentFilesUnnamed', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which says how to name them.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * git gave no answer to a question of the check: which files it ignores, or which lines have changed since a commit.
 */
export class CommentGitUnanswered extends Schema.TaggedError<
  CommentGitUnanswered,
  {
    readonly brand: unique symbol;
  }
>()('CommentGitUnanswered', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which quotes git.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
