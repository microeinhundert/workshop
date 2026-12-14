import { ruleTester } from '@microeinhundert/oxlint-config/rule-tester';

import { noStatusLiteralInSql } from '#src/app/lint/no-status-literal-in-sql.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'statusLiteral',
};

/**
 * A SQL adapter's module.
 */
const ADAPTER = 'src/features/generations/api/sql-generations.ts';

ruleTester.run('studio/no-status-literal-in-sql', noStatusLiteralInSql, {
  invalid: [
    {
      code: "const live = this.sql`SELECT 1 FROM generations WHERE user_id = ${userId} AND status <> 'Deleted'`;",
      errors: [ERROR],
      filename: ADAPTER,
      name: 'a status compared with a literal in a statement of `this.sql`',
    },
    {
      code: "const live = sql`status = 'Ready'`;",
      errors: [ERROR],
      filename: ADAPTER,
      name: 'a status equal to a literal in a fragment of `sql`',
    },
    {
      code: "const unfinished = rows.sql`generations.status NOT IN ('Deleted', 'Ready')`;",
      errors: [ERROR],
      filename: ADAPTER,
      name: 'a status in a list of literals, on a client read from another object',
    },
    {
      code: "const cleared = this.sql`favorited_at = CASE WHEN excluded.status = 'Deleted' THEN NULL ELSE favorited_at END WHERE ${key}`;",
      errors: [ERROR],
      filename: ADAPTER,
      name: 'a status literal after an interpolation-free prefix of a longer statement',
    },
    {
      code: "const live = sql`status != 'Deleted'`;",
      errors: [ERROR],
      filename: 'src/shared/api/sql-user-erasure.ts',
      name: 'a status literal in an adapter of another layer',
    },
    {
      code: "const live = sql`'Deleted' <> status`;",
      errors: [ERROR],
      filename: ADAPTER,
      name: 'a literal compared with a status, the literal first',
    },
    {
      code: "const live = sql`status IS NOT 'Deleted'`;",
      errors: [ERROR],
      filename: ADAPTER,
      name: 'a status compared with `IS NOT`',
    },
    {
      code: "const ready = sql`status == 'Ready'`;",
      errors: [ERROR],
      filename: ADAPTER,
      name: 'a status compared with `==`',
    },
    {
      code: "const ready = sql`\"status\" = 'Ready'`;",
      errors: [ERROR],
      filename: ADAPTER,
      name: 'a status under a quoted identifier',
    },
    {
      code: "const rank = sql`CASE status WHEN 'Ready' THEN 0 ELSE 1 END`;",
      errors: [ERROR],
      filename: ADAPTER,
      name: 'a status matched by a `CASE`',
    },
    {
      code: "const ready = sql`json_extract(body, '$.status') = 'Ready'`;",
      errors: [ERROR],
      filename: ADAPTER,
      name: 'the status of a JSON body',
    },
    {
      code: "const ready = sql`'Ready' IN (status)`;",
      errors: [ERROR],
      filename: ADAPTER,
      name: 'a literal looked up in a list that holds the status',
    },
    {
      code: "const ended = sql`status IN (${first}, 'Ready')`;",
      errors: [ERROR],
      filename: ADAPTER,
      name: 'a literal behind a bound value of a list',
    },
  ],
  valid: [
    {
      code: "export const liveGenerationRows = (sql) => { return sql`status <> 'Deleted'`; };",
      filename: 'src/shared/api/database/live-generation-rows.ts',
      name: 'the owner of the live-rows condition',
    },
    {
      code: "const index = sql`CREATE INDEX generations_images ON generations (user_id, created) WHERE kind = 'generation' AND status <> 'Deleted'`;",
      filename: 'src/shared/api/migrations/0008-image-and-group-listings.ts',
      name: 'a migration, which records the schema as it was written',
    },
    {
      code: 'const saved = this.sql`UPDATE generations SET status = ${row.status} WHERE user_id = ${userId} AND ${this.sql.in("status", before)}`;',
      filename: ADAPTER,
      name: 'a status bound from a value',
    },
    {
      code: "const groups = this.sql`${this.sql.in('status', before)} AND kind = 'group'`;",
      filename: ADAPTER,
      name: 'a literal of another column after a bound list of statuses',
    },
    {
      code: "const groups = this.sql`status IN (${first}) AND kind = 'group'`;",
      filename: ADAPTER,
      name: 'a literal of another column after a list of bound statuses',
    },
    {
      code: "const groups = this.sql`kind = 'group'`;",
      filename: ADAPTER,
      name: 'a literal compared with another column',
    },
    {
      code: "const isDeleted = record.status === 'Deleted';",
      filename: ADAPTER,
      name: 'a status literal outside SQL',
    },
    {
      code: "const text = html`status = 'Ready'`;",
      filename: ADAPTER,
      name: 'a template of another tag',
    },
    {
      code: "const live = this.sql`${liveGenerationRows(this.sql)} AND kind = 'generation'`;",
      filename: ADAPTER,
      name: 'the live-rows condition, interpolated',
    },
  ],
});
