import { defineRule } from 'vite-plus/lint/plugins';

import { isMemberNamed } from '../../shared/lib/member-name.ts';

/**
 * Bans `withTransaction` of an `SqlClient` in application source: the D1 client supports no transactions, so on the
 * Worker `withTransaction` dies with the defect "transactions are not supported in D1" (`@effect/sql-d1`'s
 * `transactionAcquirer`), while the SQLite test database runs the same code inside a real transaction and passes. A
 * write to one row that must be atomic is one statement, and a write that changes several rows together is one D1
 * batch.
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
      description: 'Disallow SQL transactions, which die on D1.',
    },
    messages: {
      transaction:
        'The D1 client supports no transactions: on the Worker `withTransaction` dies with a defect, though the SQLite test database runs it. Write one row atomically in one statement, and several rows together as one batch (`RecordDatabase.atomically`).',
    },
    type: 'problem',
  },
});
