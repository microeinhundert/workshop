import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A file or folder of the sources is not there: one a person named, neither from the stage's folder nor from the
 * repository's, or one the stage keeps its sources in.
 */
export class SourcesMissing extends Schema.TaggedError<
  SourcesMissing,
  {
    readonly brand: unique symbol;
  }
>()('SourcesMissing', {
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
 * A file or folder named for a command that reads the sources lies outside the stage's folder.
 */
export class SourcesOutside extends Schema.TaggedError<
  SourcesOutside,
  {
    readonly brand: unique symbol;
  }
>()('SourcesOutside', {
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
 * A source stands behind a link in the source folders, so it may stand anywhere.
 */
export class SourcesLinked extends Schema.TaggedError<
  SourcesLinked,
  {
    readonly brand: unique symbol;
  }
>()('SourcesLinked', {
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
 * git gave no answer to a question about the sources: which files it ignores, or which lines have changed since a
 * commit.
 */
export class SourceGitUnanswered extends Schema.TaggedError<
  SourceGitUnanswered,
  {
    readonly brand: unique symbol;
  }
>()('SourceGitUnanswered', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which quotes git.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
