import { requireUserScopedSql } from '#src/app/lint/require-user-scoped-sql.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'unscopedSql',
};

/**
 * A per-user adapter's module.
 */
const ADAPTER = 'src/features/notes/api/sql-notes.ts';

ruleTester.run('studio/require-user-scoped-sql', requireUserScopedSql, {
  invalid: [
    {
      code: 'class Notes { scope = this.userId; read = () => { return this.sql`SELECT body FROM notes WHERE id = ${id}`; }; }',
      errors: [ERROR],
      filename: ADAPTER,
      name: 'a select that names no user column',
    },
    {
      code: 'class Notes { scope = this.userId; drop = () => { return this.sql`DELETE FROM notes WHERE owner = ${owner}`; }; }',
      errors: [ERROR],
      filename: ADAPTER,
      name: 'a delete of every row',
    },
    {
      code: 'class Notes { scope = this.userId; read = () => { return sql`SELECT body FROM notes WHERE owner = ${owner}`; }; }',
      errors: [ERROR],
      filename: ADAPTER,
      name: 'the bare sql tag',
    },
  ],
  valid: [
    {
      code: 'class Notes { userId = 1; read = () => { return this.sql`SELECT body FROM notes WHERE user_id = ${this.userId}`; }; }',
      filename: ADAPTER,
      name: 'a select scoped to the user',
    },
    {
      code: 'class Notes { userId = 1; save = () => { return this.sql`INSERT INTO notes (user_id, body) VALUES (${this.userId}, ${body})`; }; }',
      filename: ADAPTER,
      name: 'an insert of the user column',
    },
    {
      code: 'class Notes { userId = 1; purge = () => {\n  // studio-allow-unscoped-sql: the nightly purge covers every user.\n  return this.sql`DELETE FROM notes WHERE saved_at < ${cutoff}`;\n}; }',
      filename: ADAPTER,
      name: 'a global statement with the allow comment',
    },
    {
      code: 'class Notes { read = () => { return this.sql`SELECT body FROM notes`; }; }',
      filename: ADAPTER,
      name: 'a module that never reads the user id',
    },
    {
      code: 'class Notes { userId = 1; read = () => { return this.sql`SELECT body FROM notes`; }; }',
      filename: 'src/features/notes/model/notes.ts',
      name: 'a module that is no adapter',
    },
    {
      code: 'class Notes { userId = 1; read = () => { return query`SELECT body FROM notes`; }; }',
      filename: ADAPTER,
      name: 'another template tag',
    },
    {
      code: 'class Notes { userId = 1; read = () => { return this.sql`SELECT body FROM notes WHERE ${noteKey(this, ref)}`; }; }',
      filename: ADAPTER,
      name: 'a scope built by a helper that is handed the adapter',
    },
    {
      code: 'class Notes { userId = 1; read = () => { return this.sql`UPDATE notes SET body = ${body} WHERE ${this.liveNote(ref)}`; }; }',
      filename: ADAPTER,
      name: 'a scope built by a method of the adapter',
    },
    {
      code: 'class Notes { userId = 1; read = () => { return this.list([this.sql`is_listed = 1`]); }; }',
      filename: ADAPTER,
      name: 'a fragment, which is no statement',
    },
  ],
});
