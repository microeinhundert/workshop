import { type RuleTable, rulePlugin } from '@microeinhundert/oxlint-config/rule-kit';

import type { Architecture } from '../shared/model/architecture.ts';
import { hexagonalArchitectureRule } from './lint/hexagonal-architecture-rule.ts';

/**
 * The parts of a package's architecture plugin, from one table: the Oxlint plugin with the rule,
 * `<name>/hexagonal-architecture`, that enforces the given architecture, guarded so a crash of the rule is reported
 * once, cause first, and not once for every linted file, and the configuration that enables it as an error. The
 * package's own rules go in `others` and share the plugin's name, since a project's rules carry its name as their
 * namespace and one name makes one plugin. A package
 * default-exports `plugin` from a module of its own and adds `config(<that module's specifier>)` to its lint
 * configuration with `withRulePlugins`, so the rule's name and level are written here alone.
 */
export const architectureRulePlugin = <Role extends string>(name: string, architecture: Architecture<Role>, others: RuleTable = {}) => {
  return rulePlugin(name, {
    ...others,
    'hexagonal-architecture': {
      level: 'error',
      rule: hexagonalArchitectureRule(architecture),
    },
  });
};
