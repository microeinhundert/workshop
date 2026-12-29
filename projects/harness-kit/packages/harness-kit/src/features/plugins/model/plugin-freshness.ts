import { Array, Function, Match, Option } from 'effect';

import type { PluginFreshnessSettings } from '#src/features/plugins/model/plugin-freshness-options.ts';
import { codeSpan, commandSpan, shellWord, UNNAMABLE } from '#src/shared/model/printed-text.ts';

/**
 * An installed plugin: its name and the marketplace it comes from.
 */
export interface PluginRef {
  readonly marketplace: string;
  readonly name: string;
}

/**
 * Whether the settings check the plugin: every plugin without a list,
 * else the ones the list names, by name or by `<name>@<marketplace>`.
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
