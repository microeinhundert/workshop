import { defineRule } from 'vite-plus/lint/plugins';

import { isMemberNamed } from '../../shared/lib/member-name.ts';

/**
 * Bans `withTransaction` of an `SqlClient` in application source: D1 does not run SQL transactions, so the
 * transaction a SQLite test database would honour gives no atomicity on the Worker. A write to one row that must be
 * atomic is one statement, and a write that changes several rows together is one D1 batch.
 */
export const noSqlTransaction = defineRule({
  create: (context) => {
    return {
      MemberExpression: (node) => {
        if (!isMemberNamed(node, 'withTransaction')) {
          return;
        }

        context.report({
          messageId: 'transaction',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow SQL transactions, which D1 does not run.',
    },
    messages: {
      transaction: 'D1 does not run SQL transactions, so this gives no atomicity on the Worker. Write one row atomically in one statement, and several rows together as one batch (`RecordDatabase.atomically`).',
    },
    type: 'problem',
  },
});
