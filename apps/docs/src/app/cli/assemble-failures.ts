import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A project's docs app has built pages but no metadata beside them: its build did not finish, or is an older one. It is
 * made for the reason `NotFound` alone, which the message says by naming the file that is missing, so the `cause` holds
 * nothing more for the person who reads the message; any other reason fails as the `PlatformError` it is.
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

/**
 * A shared app that is a part of the site has no pages, or pages built from other files than there are now.
 */
export class SitePartNotReady extends Schema.TaggedError<
  SitePartNotReady,
  {
    readonly brand: unique symbol;
  }
>()('SitePartNotReady', {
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
 * A shared app asks for a path of the site that a project, another part or the site itself has.
 */
export class SitePathTaken extends Schema.TaggedError<
  SitePathTaken,
  {
    readonly brand: unique symbol;
  }
>()('SitePathTaken', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the assembly stops: the message, which says who has the path.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A page of the deployment has no head, so nothing in it can keep it out of search engines.
 */
export class PageWithoutHead extends Schema.TaggedError<
  PageWithoutHead,
  {
    readonly brand: unique symbol;
  }
>()('PageWithoutHead', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the assembly stops: the message, which names the page.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
