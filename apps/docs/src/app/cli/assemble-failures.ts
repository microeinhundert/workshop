import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A project's docs app has built pages but no metadata beside them: its build did not finish, or is an older one.
 */
export class ProjectMetadataMissing extends Schema.TaggedError<
  ProjectMetadataMissing,
  {
    readonly brand: unique symbol;
  }
>()('ProjectMetadataMissing', {
  cause: ServerOnlyCause,
  message: Schema.String,
}) {
  /**
   * What a person reads when the assembly stops: the message, which says what to build or run.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * No project has built docs to assemble.
 */
export class NoDocumentedProjects extends Schema.TaggedError<
  NoDocumentedProjects,
  {
    readonly brand: unique symbol;
  }
>()('NoDocumentedProjects', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the assembly stops: the message, which says what to build or run.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
