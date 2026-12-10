import { Record } from 'effect';
import type { OxlintConfig } from 'vite-plus/lint';
import { definePlugin, type Plugin, type Rule } from 'vite-plus/lint/plugins';

import { guardedRule } from './guarded-rule.ts';

/**
 * The setting of a rule in a lint configuration: a severity, or a severity with the rule's options.
 */
export type RuleLevel = NonNullable<OxlintConfig['rules']>[string];

/**
 * One rule of a plugin's table: the rule, the level the plugin's configuration enables it at (`off` for a rule that a
 * package enables where it applies, or that only some files follow) and, for a rule that is not an error, why.
 */
export interface RuleEntry {
  readonly level: RuleLevel;
  readonly note?: string;
  readonly rule: Rule;
}

/**
 * The level of each rule of a plugin by its qualified name.
 */
export type RuleLevels = { readonly [Key in string]: RuleLevel };

/**
 * The rules of a plugin by name: the one list the plugin, its configuration and its tests read.
 */
export type RuleTable = { readonly [Key in string]: RuleEntry };

/**
 * A rule plugin as a package adds it to the house preset (`withRulePlugins`): the plugin modules Oxlint loads (resolved
 * from the package, so a package specifier such as `@microeinhundert/<project>-lint-rules/plugin`) and the rules they
 * enable.
 */
export interface RulePlugin {
  readonly jsPlugins: readonly string[];
  readonly rules: NonNullable<OxlintConfig['rules']>;
}

/**
 * What a table of rules makes: the Oxlint plugin, the rules record of its configuration, and the configuration
 * fragment.
 */
export interface RulePluginParts {
  /**
   * The fragment a package adds to its lint configuration: the plugin module that exports `plugin`, and `rules`.
   */
  readonly config: (specifier: string) => RulePlugin;
  /**
   * The Oxlint plugin, every rule guarded under its qualified name.
   */
  readonly plugin: Plugin;
  /**
   * The level of every rule of the table by its qualified name (`<namespace>/<name>`).
   */
  readonly rules: RuleLevels;
}

/**
 * The level of every rule of a table by its qualified name.
 */
const rulesOf = (namespace: string, table: RuleTable): RuleLevels => {
  return Record.mapEntries(table, ({ level }, name) => {
    return [`${namespace}/${name}`, level];
  });
};

/**
 * A plugin's rules from one table per namespace: the Oxlint plugin, with each rule guarded so a crash is reported once
 * under its qualified name (`guardedRule`), and the configuration that enables them (a rule is named once, in the
 * table, and its level sits beside it). A plugin module default-exports `plugin`; a package adds
 * `config(<its specifier>)` to its lint configuration.
 */
export const rulePlugin = (namespace: string, table: RuleTable): RulePluginParts => {
  return {
    config: (specifier) => {
      return {
        jsPlugins: [specifier],
        rules: rulesOf(namespace, table),
      };
    },
    plugin: definePlugin({
      meta: {
        name: namespace,
      },
      rules: Record.map(table, ({ rule }, name) => {
        return guardedRule(`${namespace}/${name}`, rule);
      }),
    }),
    rules: rulesOf(namespace, table),
  };
};
