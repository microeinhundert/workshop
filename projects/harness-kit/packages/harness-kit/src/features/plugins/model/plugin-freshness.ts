// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Array, type Duration, Function, Match, Option, Schema } from 'effect';

import { sessionStartDeadline } from '#src/features/session/model/session-start-deadline.ts';
import { codeSpan, commandSpan, shellWord, UNNAMABLE } from '#src/shared/model/printed-text.ts';

/**
 * The options of the plugin-freshness Policy, as a configuration writes them. Each option's meaning and default are on
 * the option itself, its `description` annotation and decoding default, which the reference (`optionsReference`) and
 * the docs site's option tables render.
 */
export const PluginFreshnessOptionsSchema = Schema.Struct({
  deadlineMillis: Schema.optionalKey(
    Schema.Int.check(Schema.isGreaterThan(0)).annotate({
      description: 'How long the check may take, in milliseconds, before it says why it could not finish (6000 when absent).',
    }),
  ),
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
 * The plugin-freshness options with their defaults filled in; the plugins only where the options name some.
 */
export interface PluginFreshnessSettings {
  readonly deadline: Duration.Duration;
  readonly plugins: Option.Option<readonly string[]>;
}

/**
 * The settings for the given options, defaults filled in.
 */
export const pluginFreshnessSettings = (options: PluginFreshnessOptions): PluginFreshnessSettings => {
  return {
    deadline: sessionStartDeadline(Option.fromUndefinedOr(options.deadlineMillis)),
    plugins: Option.fromUndefinedOr(options.plugins),
  };
};

/**
 * An installed plugin: its name and the marketplace it comes from.
 */
export interface PluginRef {
  readonly marketplace: string;
  readonly name: string;
}

/**
 * Whether the settings check the plugin: every plugin without a list, else the ones the list names, by name or by
 * `<name>@<marketplace>`.
 */
export const isChecked = (settings: PluginFreshnessSettings, ref: PluginRef): boolean => {
  return Option.match(settings.plugins, {
    onNone: Function.constTrue,
    onSome: (listed) => {
      return Array.contains(listed, ref.name) || Array.contains(listed, `${ref.name}@${ref.marketplace}`);
    },
  });
};

/**
 * Where a newer version was found.
 */
type NewerSource = 'cache' | 'marketplace';

/**
 * A plugin that runs an older version than one found beside it.
 */
export interface StalePlugin {
  readonly installed: string;
  readonly newer: string;
  readonly ref: PluginRef;
  readonly source: NewerSource;
}

/**
 * Where a newer version is, as a note says it.
 */
const placeOf = (source: NewerSource): string => {
  return Match.value(source).pipe(Match.when('cache', Function.constant('in the plugin cache')), Match.when('marketplace', Function.constant("in the marketplace's checkout")), Match.exhaustive);
};

/**
 * The note for a stale plugin: the plugin, both versions, where the newer one is, and the command that updates it.
 */
export const staleNote = ({ installed, newer, ref, source }: StalePlugin): string => {
  const update = Option.match(shellWord(`${ref.name}@${ref.marketplace}`), {
    onNone: Function.constant(`Its name ${UNNAMABLE}: update it from the \`/plugin\` menu`),
    onSome: (word) => {
      return `Update it with ${commandSpan(`claude plugin update ${word}`)}`;
    },
  });

  return `The plugin ${codeSpan(ref.name)} of the marketplace ${codeSpan(ref.marketplace)} runs version ${installed}, but ${newer} is available ${placeOf(source)}. ${update}, then restart Claude Code.`;
};
