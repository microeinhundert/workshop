import { guardedRule } from '@studio/oxlint-config/rule-kit/guarded-rule.ts';
import { Record } from 'effect';
import { definePlugin } from 'vite-plus/lint/plugins';

import { preferStudioSelect } from './lint/prefer-studio-select.ts';
import { requireUserScopedSql } from './lint/require-user-scoped-sql.ts';

/**
 * The Studio's own lint rules: they name the Studio's select component and the Site's per-user tables, so they belong
 * to the Studio and not to the house preset. Each rule is guarded, so a crash of a rule is reported once, cause first.
 */
export default definePlugin({
  meta: {
    name: 'studio',
  },
  rules: Record.map(
    {
      'prefer-studio-select': preferStudioSelect,
      'require-user-scoped-sql': requireUserScopedSql,
    },
    (rule, name) => {
      return guardedRule(name, rule);
    },
  ),
});
