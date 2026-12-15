import { rulePlugin } from '@microeinhundert/oxlint-config/rule-kit';

import { noBareIgnoreInClientModule } from './lint/no-bare-ignore-in-client-module.ts';
import { noBooleanLiteralInMessage } from './lint/no-boolean-literal-in-message.ts';
import { noDiscardedSaveOutcome } from './lint/no-discarded-save-outcome.ts';
import { noStatusLiteralInSql } from './lint/no-status-literal-in-sql.ts';
import { preferStudioSelect } from './lint/prefer-studio-select.ts';
import { requireSettleCall } from './lint/require-settle-call.ts';
import { requireUserScopedSql } from './lint/require-user-scoped-sql.ts';

/**
 * The Studio's own lint rules: they name the Studio's select component, the Site's `settleCall`, its per-user tables,
 * its stored statuses and its generation repository, so they belong to the Studio and not to the house preset. The
 * plugin (`plugin.ts`) and the rules the Studio's packages enable (`rules.ts`) come from this one table.
 */
export const STUDIO_PLUGIN = rulePlugin('studio', {
  'no-bare-ignore-in-client-module': {
    level: 'off',
    note: 'The Site enables it, since only it has the `ignoreLogged` helpers.',
    rule: noBareIgnoreInClientModule,
  },
  'no-boolean-literal-in-message': {
    level: 'off',
    note: 'The Site enables it, since only it has Effect UI components whose messages and events the rule names.',
    rule: noBooleanLiteralInMessage,
  },
  'no-discarded-save-outcome': {
    level: 'off',
    note: 'The Site enables it, since only it has the generation repository and its `SaveOutcome`.',
    rule: noDiscardedSaveOutcome,
  },
  'no-status-literal-in-sql': {
    level: 'off',
    note: 'The Site enables it, since only it has the `generations` table and its transition table.',
    rule: noStatusLiteralInSql,
  },
  'prefer-studio-select': {
    level: 'error',
    rule: preferStudioSelect,
  },
  'require-settle-call': {
    level: 'off',
    note: 'The Site enables it, since only it has `settleCall`.',
    rule: requireSettleCall,
  },
  'require-user-scoped-sql': {
    level: 'off',
    note: 'The Site enables it, since only it has per-user SQL adapters.',
    rule: requireUserScopedSql,
  },
});
