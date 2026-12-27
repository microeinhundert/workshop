// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Duration, Function, Option, Schema } from 'effect';

import { sessionStartDeadline } from '#src/features/session/model/session-start-deadline.ts';

/**
 * The options of the codegraph Policy, as a configuration writes them. Each option's meaning and default are on the
 * option itself, in its `description` annotation, which the reference (`optionsReference`) and the docs site's option
 * tables render; `codeGraphSettings` fills in the defaults.
 */
export const CodeGraphOptionsSchema = Schema.Struct({
  bin: Schema.optionalKey(
    Schema.NonEmptyString.annotate({
      description: "The `codegraph` command, relative to the checkout the session works in or absolute; `node_modules/.bin/codegraph`, the checkout's own, when absent.",
      examples: ['node_modules/.bin/codegraph'],
    }),
  ),
  context: Schema.optionalKey(
    Schema.Boolean.annotate({
      description: 'Whether a synced index adds the context that tells the agent to ask CodeGraph first (`true` when absent); a skipped or failed sync is reported either way.',
    }),
  ),
  deadlineMillis: Schema.optionalKey(
    Schema.Int.check(Schema.isGreaterThan(0)).annotate({
      description: 'How long the sync may take, in milliseconds, before the session starts (or stops) without it (6000 when absent).',
    }),
  ),
  debounceMillis: Schema.optionalKey(
    Schema.Int.check(Schema.isGreaterThan(0)).annotate({
      description: 'How long after a sync at a stop the next stop of the session skips the sync, in milliseconds (60000 when absent); it applies only with `syncAtStop`.',
    }),
  ),
  installCommand: Schema.optionalKey(
    Schema.NonEmptyString.annotate({
      description: "The command the skip note tells the agent to run; the project's package manager's (`npm ci`, `pnpm install --frozen-lockfile`) when absent.",
      examples: ['npm ci'],
    }),
  ),
  syncAtStop: Schema.optionalKey(
    Schema.Boolean.annotate({
      description: "Whether a stop of a session that touched files syncs the checkout's index, so the next session or subagent reads it current without a CodeGraph MCP server watching it (`false` when absent); a failed sync lets the stop through.",
    }),
  ),
});

/**
 * The options of the codegraph Policy.
 */
export type CodeGraphOptions = typeof CodeGraphOptionsSchema.Type;

/**
 * The codegraph options with their defaults filled in; the install command only where the options name one, since the
 * default is the project's package manager's.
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
 * The `codegraph` command when the options name none: the checkout's own pinned one.
 */
const DEFAULT_BIN = 'node_modules/.bin/codegraph';

/**
 * How long after a sync at a stop the next stop skips it when the options name no time.
 */
const DEFAULT_DEBOUNCE = Duration.minutes(1);

/**
 * The debounce time of the options: `debounceMillis` where they give it, else {@link DEFAULT_DEBOUNCE}.
 */
const debounceOf = (debounceMillis: Option.Option<number>) => {
  return Option.match(debounceMillis, {
    onNone: Function.constant(DEFAULT_DEBOUNCE),
    onSome: Duration.millis,
  });
};

/**
 * The settings for the given options, defaults filled in.
 */
export const codeGraphSettings = (options: CodeGraphOptions): CodeGraphSettings => {
  return {
    bin: options.bin ?? DEFAULT_BIN,
    context: options.context ?? true,
    deadline: sessionStartDeadline(Option.fromUndefinedOr(options.deadlineMillis)),
    debounce: debounceOf(Option.fromUndefinedOr(options.debounceMillis)),
    installCommand: Option.fromUndefinedOr(options.installCommand),
    syncAtStop: options.syncAtStop ?? false,
  };
};
