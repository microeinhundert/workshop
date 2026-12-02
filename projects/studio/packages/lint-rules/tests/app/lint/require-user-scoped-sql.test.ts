import { ruleTester } from '@microeinhundert/oxlint-config/rule-tester';

import { requireUserScopedSql } from '#src/app/lint/require-user-scoped-sql.ts';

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

/**
 * The start of an adapter class that reads the user id elsewhere, so that the module counts as a per-user adapter.
 */
const CLASS = 'class Notes { scope = this.userId; ';

ruleTester.run('studio/require-user-scoped-sql', requireUserScopedSql, {
  invalid: [
    {
      code: `${CLASS}drop = () => { return this.sql\`DELETE FROM notes WHERE id = \${id} RETURNING user_id\`; }; }`,
      errors: [ERROR],
      filename: ADAPTER,
      name: 'a user column that only appears in RETURNING',
    },
    {
      code: `${CLASS}give = () => { return this.sql\`UPDATE notes SET owner = \${this.userId} WHERE id = \${id}\`; }; }`,
      errors: [ERROR],
      filename: ADAPTER,
      name: 'this.userId written by a SET clause',
    },
    {
      code: `${CLASS}drop = () => { return this.sql\`DELETE FROM notes WHERE id = \${id} RETURNING \${this.userId}\`; }; }`,
      errors: [ERROR],
      filename: ADAPTER,
      name: 'this.userId only in RETURNING',
    },
    {
      code: `${CLASS}save = () => { return this.sql\`INSERT INTO notes (owner, body) VALUES (\${this.userId}, \${body})\`; }; }`,
      errors: [ERROR],
      filename: ADAPTER,
      name: 'this.userId in the values of a column list without the user column',
    },
    {
      code: `${CLASS}read = () => { return this.sql\`SELECT body FROM notes WHERE id = \${id}\`; }; }`,
      errors: [ERROR],
      filename: ADAPTER,
      name: 'a select that names no user column',
    },
    {
      code: `${CLASS}drop = () => { return this.sql\`DELETE FROM notes WHERE owner = \${owner}\`; }; }`,
      errors: [ERROR],
      filename: ADAPTER,
      name: 'a delete of rows by another column',
    },
    {
      code: `${CLASS}read = () => { return sql\`SELECT body FROM notes WHERE owner = \${owner}\`; }; }`,
      errors: [ERROR],
      filename: ADAPTER,
      name: 'the bare sql tag',
    },
    {
      code: `${CLASS}read = () => { return this.sql\`SELECT body FROM notes WHERE \${encodeCursor(this, after)}\`; }; }`,
      errors: [ERROR],
      filename: ADAPTER,
      name: 'a helper that is handed the adapter but is neither listed nor names the user column',
    },
    {
      code: `${CLASS}cursorOf = (x) => { return x; }; read = () => { return this.sql\`SELECT body FROM notes WHERE \${this.cursorOf(x)}\`; }; }`,
      errors: [ERROR],
      filename: ADAPTER,
      name: 'a method of the adapter that does not name the user column',
    },
    {
      code: `${CLASS}read = (input) => { return this.sql\`SELECT body FROM notes WHERE owner = \${input.userId}\`; }; }`,
      errors: [ERROR],
      filename: ADAPTER,
      name: 'the user id of another value',
    },
    {
      code: `${CLASS}read = () => { return this.sql\`SELECT user_id FROM notes\`; }; }`,
      errors: [ERROR],
      filename: ADAPTER,
      name: 'a select of the user column without a condition',
    },
    {
      code: `${CLASS}read = () => { return this.sql.unsafe('SELECT body FROM notes'); }; }`,
      errors: [ERROR],
      filename: ADAPTER,
      name: 'an unsafe statement without a scope',
    },
    {
      code: `${CLASS}read = (text) => { return this.sql.unsafe(text); }; }`,
      errors: [ERROR],
      filename: ADAPTER,
      name: 'an unsafe statement that is not static',
    },
    {
      code: `// studio-allow-unscoped-sql: the whole class is global.\nclass Notes { scope = this.userId; read = () => { return this.sql\`SELECT body FROM notes\`; }; }`,
      errors: [ERROR],
      filename: ADAPTER,
      name: 'a comment above the class allows none of its statements',
    },
  ],
  valid: [
    {
      code: `${CLASS}save = () => { return this.sql\`UPDATE notes SET body = \${body} WHERE id = \${id} AND owner = \${this.userId}\`; }; }`,
      filename: ADAPTER,
      name: 'an update scoped by this.userId in its WHERE condition',
    },
    {
      code: `${CLASS}drop = () => { return this.sql\`DELETE FROM notes WHERE user_id = \${this.userId} RETURNING user_id\`; }; }`,
      filename: ADAPTER,
      name: 'a user column in the WHERE condition and in RETURNING',
    },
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
      code: 'class Notes { userId = 1; save = () => { return this.sql`INSERT INTO notes (body) VALUES (${body}) ON CONFLICT (user_id, id) DO NOTHING`; }; }',
      filename: ADAPTER,
      name: 'a conflict target that names the user column',
    },
    {
      code: 'class Notes { userId = 1; save = () => { return this.sql`INSERT INTO notes ${this.sql.insert({ body, userId: this.userId })}`; }; }',
      filename: ADAPTER,
      name: 'an insert of a row built with this.userId',
    },
    {
      code: `${CLASS}purge = () => {\n  // studio-allow-unscoped-sql: the nightly purge covers every user.\n  return this.sql\`DELETE FROM notes WHERE saved_at < \${cutoff}\`;\n}; }`,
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
      code: `${CLASS}read = () => { return query\`SELECT body FROM notes\`; }; }`,
      filename: ADAPTER,
      name: 'another template tag',
    },
    {
      code: `${CLASS}read = () => { return this.sql\`SELECT body FROM notes WHERE \${generationRowKey(this, ref)}\`; }; }`,
      filename: ADAPTER,
      name: 'a listed helper that is handed the adapter',
    },
    {
      code: `const noteKey = (adapter, ref) => { return adapter.sql\`user_id = \${adapter.userId} AND id = \${ref}\`; };\n${CLASS}read = () => { return this.sql\`SELECT body FROM notes WHERE \${noteKey(this, ref)}\`; }; }`,
      filename: ADAPTER,
      name: 'a helper of the module that names the user column',
    },
    {
      code: `${CLASS}liveNote = (ref) => { return this.sql\`user_id = \${this.userId} AND id = \${ref}\`; }; read = () => { return this.sql\`SELECT body FROM notes WHERE \${this.liveNote(ref)}\`; }; }`,
      filename: ADAPTER,
      name: 'a method of the adapter that names the user column',
    },
    {
      code: `${CLASS}read = () => { return this.sql\`UPDATE notes SET body = \${body} WHERE \${this.liveGeneration(mark)}\`; }; }`,
      filename: ADAPTER,
      name: 'a listed method of the adapter',
    },
    {
      code: 'class Notes { userId = 1; read = () => { return this.sql.unsafe(`SELECT body FROM notes WHERE user_id = ${this.userId}`); }; }',
      filename: ADAPTER,
      name: 'an unsafe statement scoped to the user',
    },
    {
      code: `${CLASS}read = () => { return this.list([this.sql\`is_listed = 1\`]); }; }`,
      filename: ADAPTER,
      name: 'a fragment, which is no statement',
    },
  ],
});
