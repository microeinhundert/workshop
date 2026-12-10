import { Schema } from 'effect';

/**
 * The repository is not a project of the catalog: no entry has its name, or the project source command answers
 * `not_found`. A failure of its own, so a caller tells "unlisted" apart from "cannot tell" by its tag, never by its
 * text. It carries the repository's name and the stack detected at the repository root (none when no marker is found),
 * which an unlisted repository works with.
 */
export class NotListed extends Schema.TaggedError<
  NotListed,
  {
    readonly brand: unique symbol;
  }
>()('NotListed', {
  detectedStack: Schema.Option(Schema.String),
  message: Schema.String,
  repository: Schema.String,
}) {}

/**
 * The project catalog has problems: every one of them, each a line naming where it is (`projects[2]`, `project api`,
 * `kind tool`).
 */
export class ProjectCatalogInvalid extends Schema.TaggedError<
  ProjectCatalogInvalid,
  {
    readonly brand: unique symbol;
  }
>()('ProjectCatalogInvalid', {
  fix: Schema.String,
  message: Schema.String,
  problems: Schema.Array(Schema.String),
  source: Schema.String,
}) {}

/**
 * The project source cannot be read: its file is missing or not JSON, or its command fails or answers what the
 * protocol does not allow.
 */
export class ProjectSourceFailed extends Schema.TaggedError<
  ProjectSourceFailed,
  {
    readonly brand: unique symbol;
  }
>()('ProjectSourceFailed', {
  fix: Schema.String,
  message: Schema.String,
  source: Schema.String,
}) {}

/**
 * Why a repository's project could not be resolved, apart from it not being listed.
 */
export type ProjectUnresolved = ProjectCatalogInvalid | ProjectSourceFailed;
