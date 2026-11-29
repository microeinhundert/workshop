import { noSqlTransaction } from '#src/app/lint/no-sql-transaction.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected transaction reports.
 */
const ERROR = {
  messageId: 'transaction',
};

ruleTester.run('studio/no-sql-transaction', noSqlTransaction, {
  invalid: [
    {
      code: 'const saved = sql.withTransaction(Effect.all([insertDraft, insertImages], { concurrency: 1 }));',
      errors: [ERROR],
    },
    {
      code: "const saved = database.sql['withTransaction'](insertDraft);",
      errors: [ERROR],
    },
    {
      code: 'const saved = Effect.forEach(drafts, insert, { concurrency: 1 }).pipe(sql.withTransaction);',
      errors: [ERROR],
    },
  ],
  valid: ['const saved = database.atomically([insertDraft, insertImages]);', 'const saved = sql`INSERT INTO drafts DEFAULT VALUES`;', 'const withTransaction = (statements: Statements) => { return statements; };'],
});
