// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Duration, Effect, Option, Schema } from 'effect';

import { SESSION_START_DEADLINE } from '#src/features/session/model/session-start-deadline.ts';

/**
 * The options of the codegraph Policy, as a configuration writes them. Each option's meaning and default are on the
 * option itself, its `description` annotation and decoding default, which the reference (`optionsReference`) and the
 * docs site's option tables render.
 */
export const CodeGraphOptionsSchema = Schema.Struct({
  bin: Schema.NonEmptyString.annotate({
    description: "The `codegraph` command, relative to the checkout the session works in (the checkout's own pinned one) or absolute.",
    examples: ['node_modules/.bin/codegraph'],
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed('node_modules/.bin/codegraph'))),
  context: Schema.Boolean.annotate({
    description: 'Whether a synced index adds the context that tells the agent to ask CodeGraph first; a skipped or failed sync is reported either way.',
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed(true))),
  deadlineMillis: Schema.Int.check(Schema.isGreaterThan(0))
    .annotate({
      description: 'How long the sync may take, in milliseconds, before the session starts (or stops) without it.',
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(Duration.toMillis(SESSION_START_DEADLINE)))),
  debounceMillis: Schema.Int.check(Schema.isGreaterThan(0))
    .annotate({
      description: 'How long after a sync at a stop the next stop of the session skips the sync, in milliseconds; it applies only with `syncAtStop`.',
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(60_000))),
  installCommand: Schema.optionalKey(
    Schema.NonEmptyString.annotate({
      description: "The command the skip note tells the agent to run; the project's package manager's (`npm ci`, `pnpm install --frozen-lockfile`) when absent.",
      examples: ['npm ci'],
    }),
  ),
  syncAtStop: Schema.Boolean.annotate({
    description: "Whether a stop of a session that touched files syncs the checkout's index, so the next session or subagent reads it current without a CodeGraph MCP server watching it; a failed sync lets the stop through.",
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed(false))),
});

/**
 * The options of the codegraph Policy.
 */
export type CodeGraphOptions = typeof CodeGraphOptionsSchema.Type;

/**
 * The codegraph options as the Policy uses them; the install command only where the options name one, since the default
 * is the project's package manager's.
 */
export interface CodeGraphSettings {
  readonly bin: string;
  readonly context: boolean;
  readonly deadline: Duration.Duration;
  readonly debounce: Duration.Duration;
  readonly installCommand: Option.Option<string>;
  readonly syncAtStop: boolean;
}

/**
 * The settings for the given options.
 */
export const codeGraphSettings = (options: CodeGraphOptions): CodeGraphSettings => {
  return {
    bin: options.bin,
    context: options.context,
    deadline: Duration.millis(options.deadlineMillis),
    debounce: Duration.millis(options.debounceMillis),
    installCommand: Option.fromUndefinedOr(options.installCommand),
    syncAtStop: options.syncAtStop,
  };
};
