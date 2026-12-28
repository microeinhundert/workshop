// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Duration, Effect, Option, Schema } from 'effect';

import { SESSION_START_DEADLINE } from '#src/features/session/model/session-start-deadline.ts';

/**
 * The options of the workspace-links Policy, as a configuration writes them. Each option's meaning and default are on
 * the option itself, its `description` annotation and decoding default, which the reference (`optionsReference`) and
 * the docs site's option tables render.
 */
export const WorkspaceLinksOptionsSchema = Schema.Struct({
  deadlineMillis: Schema.Int.check(Schema.isGreaterThan(0))
    .annotate({
      description: 'How long the check may take, in milliseconds, before it says why it could not finish.',
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(Duration.toMillis(SESSION_START_DEADLINE)))),
  installCommand: Schema.optionalKey(
    Schema.NonEmptyString.annotate({
      description: "The command the context tells the agent to run in the checkout; the project's package manager's when absent.",
      examples: ['npm ci'],
    }),
  ),
  manifests: Schema.optionalKey(
    Schema.NonEmptyString.annotate({
      description:
        "The glob, relative to the checkout, of its workspace packages' manifests; when absent, the manifests of the folders the `workspaces` of the checkout's root `package.json` names (an array of globs, or Yarn's `{ packages }`), none without one.",
      examples: ['packages/*/package.json'],
    }),
  ),
  scope: Schema.optionalKey(
    Schema.NonEmptyString.annotate({
      description: 'The prefix of the workspace package names the check reads, such as `@acme/`; every workspace package when absent.',
      examples: ['@acme/'],
    }),
  ),
});

/**
 * The options of the workspace-links Policy.
 */
export type WorkspaceLinksOptions = typeof WorkspaceLinksOptionsSchema.Type;

/**
 * The workspace-links options as the Policy uses them; the install command only where the options name one, since the
 * default is the project's package manager's.
 */
export interface WorkspaceLinksSettings {
  readonly deadline: Duration.Duration;
  readonly installCommand: Option.Option<string>;
  readonly manifests: Option.Option<string>;
  readonly scope: Option.Option<string>;
}

/**
 * The settings for the given options.
 */
export const workspaceLinksSettings = (options: WorkspaceLinksOptions): WorkspaceLinksSettings => {
  return {
    deadline: Duration.millis(options.deadlineMillis),
    installCommand: Option.fromUndefinedOr(options.installCommand),
    manifests: Option.fromUndefinedOr(options.manifests),
    scope: Option.fromUndefinedOr(options.scope),
  };
};
