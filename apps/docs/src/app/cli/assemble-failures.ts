import { Schema } from 'effect';

/**
 * A project's docs app has built pages but no metadata beside them: its build did not finish, or is an older one.
 */
export class ProjectMetadataMissing extends Schema.TaggedError<
  ProjectMetadataMissing,
  {
    readonly brand: unique symbol;
  }
>()('ProjectMetadataMissing', {
  message: Schema.String,
}) {}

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
}) {}
