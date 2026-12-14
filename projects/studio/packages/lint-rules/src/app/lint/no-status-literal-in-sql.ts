import { memberName } from '@microeinhundert/oxlint-config/rule-kit';
import { Array, Function, Match, Option, pipe, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

/**
 * The modules that may spell a stored status in SQL: the owner of the condition for rows that were not deleted, and the
 * migrations, which record the schema as it was written.
 */
const STATUS_OWNERS = /(?:^|\/)shared\/api\/(?:database\/live-generation-rows\.ts|migrations\/[^/]+\.ts)$/u;

/**
 * What stands for an interpolated value in the text a statement is searched in.
 */
const BOUND_VALUE = '?';

/**
 * A `status` column, plain, qualified or quoted (`status`, `excluded.status`, `"status"`), or the status read from a
 * JSON body (`json_extract(body, '$.status')`).
 */
const STATUS = String.raw`(?:\b(?:\w+\.)?"?status\b"?|\$\.status'\s*\))`;

/**
 * A comparison operator of SQLite: `=`, `==`, `<>`, `!=`, `IS` and `IS NOT`.
 */
const COMPARISON = String.raw`(?:==?|<>|!=|\bIS(?:\s+NOT)?\b)`;

/**
 * A status compared with a quoted literal, in either order and in every form SQLite reads as a comparison:
 * `status <> 'Deleted'`, `excluded.status == 'x'`, `"status" IS 'x'`, `json_extract(body, '$.status') = 'x'`,
 * `status NOT IN ('a', 'b')`, `status IN (?, 'x')` behind a bound value, `'Deleted' <> status`, `'x' IN (status)` and
 * `CASE status WHEN 'x'`.
 */
const STATUS_LITERALS = [
  new RegExp(String.raw`${STATUS}\s*${COMPARISON}\s*'`, 'iu'),
  new RegExp(String.raw`${STATUS}\s*(?:NOT\s+)?IN\s*\([^)]*'`, 'iu'),
  new RegExp(String.raw`'\s*${COMPARISON}\s*${STATUS}`, 'iu'),
  new RegExp(String.raw`'\s*(?:NOT\s+)?IN\s*\(\s*${STATUS}`, 'iu'),
  new RegExp(String.raw`\bCASE\s+${STATUS}\s*WHEN\s*'`, 'iu'),
];

/**
 * Whether a node is a `sql` client: `sql`, or `sql` read from an object (`this.sql`, `rows.sql`).
 */
const isSqlClient = (node: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('Identifier', ({ name }) => {
      return name === 'sql';
    }),
    Match.discriminator('type')('MemberExpression', (member) => {
      return Option.contains(memberName(member), 'sql');
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether the text of a template, with {@link BOUND_VALUE} for each interpolation, compares a status with a literal.
 */
const comparesStatusLiteral = (template: ESTree.TemplateLiteral): boolean => {
  const statement = pipe(
    template.quasis,
    Array.map(({ value }) => {
      return value.raw;
    }),
    Array.join(BOUND_VALUE),
  );

  return Array.some(STATUS_LITERALS, (pattern) => {
    return pattern.test(statement);
  });
};

/**
 * Reports a `sql` template that compares a `status` column, or the status of a JSON body, with a quoted literal. Which
 * stored status a save may replace is the transition table's to say (`predecessorsOf` of the Site's `generation-transitions.ts`, bound with
 * `sql.in`), and "not deleted" is the one condition `liveGenerationRows` spells, so a status written by hand into
 * another statement is a second copy of a rule that drifts from the table without failing a check. The migrations and
 * the owner of that condition are not checked.
 */
export const noStatusLiteralInSql = defineRule({
  create: (context) => {
    if (STATUS_OWNERS.test(pipe(context.filename, String.replaceAll('\\', '/')))) {
      return {};
    }

    return {
      TaggedTemplateExpression: (node) => {
        if (isSqlClient(node.tag) && comparesStatusLiteral(node.quasi)) {
          context.report({
            messageId: 'statusLiteral',
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow a stored status written as a literal into a SQL statement outside the module that owns it.',
    },
    messages: {
      statusLiteral:
        'A SQL statement does not spell a stored status: bind it from the model that owns the statuses. For the `generations` table, select rows that were not deleted with `liveGenerationRows(sql)` (`src/shared/api/database/live-generation-rows.ts`) and bind the statuses a save may replace from the transition table (`predecessorsOf`, with `sql.in`).',
    },
    type: 'problem',
  },
});
