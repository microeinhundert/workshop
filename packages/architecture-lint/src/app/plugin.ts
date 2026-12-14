import { rulePlugin } from '@microeinhundert/oxlint-config/rule-kit';

import type { Architecture } from '../shared/model/architecture.ts';
import { hexagonalArchitectureRule } from './lint/hexagonal-architecture-rule.ts';

/**
 * The parts of a package's architecture plugin, from one table: the Oxlint plugin with the one rule,
 * `<name>/hexagonal-architecture`, that enforces the given architecture, guarded so a crash of the rule is reported
 * once, cause first, and not once for every linted file, and the configuration that enables it as an error. A package
 * default-exports `plugin` from a module of its own and adds `config(<that module's specifier>)` to its lint
 * configuration with `withRulePlugins`, so the rule's name and level are written here alone.
 */
export const architectureRulePlugin = <Role extends string>(name: string, architecture: Architecture<Role>) => {
  return rulePlugin(name, {
    'hexagonal-architecture': {
      level: 'error',
      rule: hexagonalArchitectureRule(architecture),
    },
  });
};

/**
 * The Oxlint plugin of {@link architectureRulePlugin} alone, for a package that lists the plugin module in `jsPlugins`
 * and enables the rule itself.
 */
export const architecturePlugin = <Role extends string>(name: string, architecture: Architecture<Role>) => {
  return architectureRulePlugin(name, architecture).plugin;
};
