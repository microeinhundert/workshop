import { definePlugin } from 'vite-plus/lint/plugins';

import type { Architecture } from '../shared/model/architecture.ts';
import { hexagonalArchitectureRule } from './lint/hexagonal-architecture-rule.ts';

/**
 * An Oxlint plugin with one rule, `<name>/hexagonal-architecture`, that enforces the given architecture. A package
 * default-exports its plugin from a module of its own, which its lint configuration lists in `jsPlugins`.
 */
export const architecturePlugin = <Role extends string>(name: string, architecture: Architecture<Role>) => {
  return definePlugin({
    meta: {
      name,
    },
    rules: {
      'hexagonal-architecture': hexagonalArchitectureRule(architecture),
    },
  });
};
