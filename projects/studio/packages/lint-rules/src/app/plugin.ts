import { guardedRule } from '@microeinhundert/oxlint-config/rule-kit/guarded-rule.ts';
import { Record } from 'effect';
import { definePlugin } from 'vite-plus/lint/plugins';

import { noBareIgnoreInClientModule } from './lint/no-bare-ignore-in-client-module.ts';
import { preferStudioSelect } from './lint/prefer-studio-select.ts';
import { requireSettleCall } from './lint/require-settle-call.ts';
import { requireUserScopedSql } from './lint/require-user-scoped-sql.ts';

/**
 * The Studio's own lint rules: they name the Studio's select component, the Site's `settleCall` and its per-user tables, so they belong
 * to the Studio and not to the house preset. Each rule is guarded, so a crash of a rule is reported once, cause first.
 */
export default definePlugin({
  meta: {
    name: 'studio',
  },
  rules: Record.map(
    {
      'no-bare-ignore-in-client-module': noBareIgnoreInClientModule,
      'prefer-studio-select': preferStudioSelect,
      'require-settle-call': requireSettleCall,
      'require-user-scoped-sql': requireUserScopedSql,
    },
    (rule, name) => {
      return guardedRule(`studio/${name}`, rule);
    },
  ),
});
