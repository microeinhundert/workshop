import { rulePlugin } from '@microeinhundert/oxlint-config/rule-kit/rule-plugin.ts';

import type { Architecture } from '../shared/model/architecture.ts';
import { hexagonalArchitectureRule } from './lint/hexagonal-architecture-rule.ts';

/**
 * An Oxlint plugin with one rule, `<name>/hexagonal-architecture`, that enforces the given architecture, guarded so a
 * crash of the rule is reported once, cause first, and not once for every linted file. A package default-exports its
 * plugin from a module of its own, which its lint configuration lists in `jsPlugins`.
 */
export const architecturePlugin = <Role extends string>(name: string, architecture: Architecture<Role>) => {
  return rulePlugin(name, {
    'hexagonal-architecture': {
      level: 'error',
      rule: hexagonalArchitectureRule(architecture),
    },
  }).plugin;
};
