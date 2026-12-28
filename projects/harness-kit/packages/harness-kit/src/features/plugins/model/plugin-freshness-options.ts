// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Duration, Effect, Option, Schema } from 'effect';

import { SESSION_START_DEADLINE } from '#src/features/session/model/session-start-deadline.ts';

/**
 * The options of the plugin-freshness Policy, as a configuration writes them. Each option's meaning and default are on
 * the option itself, its `description` annotation and decoding default, which the reference (`optionsReference`) and
 * the docs site's option tables render.
 */
export const PluginFreshnessOptionsSchema = Schema.Struct({
  deadlineMillis: Schema.Int.check(Schema.isGreaterThan(0))
    .annotate({
      description: 'How long the check may take, in milliseconds, before it says why it could not finish.',
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(Duration.toMillis(SESSION_START_DEADLINE)))),
  plugins: Schema.optionalKey(
    Schema.Array(Schema.NonEmptyString).annotate({
      description: 'The installed plugins to check, each a plugin name (`core`, in every marketplace) or `<plugin>@<marketplace>`; every installed plugin when absent.',
      examples: [['core', 'tools@acme']],
    }),
  ),
});

/**
 * The options of the plugin-freshness Policy.
 */
export type PluginFreshnessOptions = typeof PluginFreshnessOptionsSchema.Type;

/**
 * The plugin-freshness options as the Policy uses them; the plugins only where the options name some.
 */
export interface PluginFreshnessSettings {
  readonly deadline: Duration.Duration;
  readonly plugins: Option.Option<readonly string[]>;
}

/**
 * The settings for the given options.
 */
export const pluginFreshnessSettings = (options: PluginFreshnessOptions): PluginFreshnessSettings => {
  return {
    deadline: Duration.millis(options.deadlineMillis),
    plugins: Option.fromUndefinedOr(options.plugins),
  };
};
