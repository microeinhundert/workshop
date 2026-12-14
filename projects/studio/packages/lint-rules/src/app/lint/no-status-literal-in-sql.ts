import { memberName } from '@microeinhundert/oxlint-config/rule-kit';
import { Array, Function, Match, Option, pipe, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

/**
 * The modules that may spell a stored status in SQL: the owner of the condition for rows that were not deleted, and the
 * migrations, which record the schema as it was written.
 */
const STATUS_OWNERS = /(?:^|\/)shared\/api\/(?:database\/live-generation-rows\.ts|migrations\/[^/]+\.ts)$/u;

/**
 * A `status` column compared with a quoted literal, in either order: `status <> 'Deleted'`, `excluded.status = 'x'`,
 * `status NOT IN ('a', 'b')`, `'Deleted' <> status`.
 */
const STATUS_LITERALS = [/\bstatus\s*(?:=|<>|!=|(?:NOT\s+)?IN\s*\()\s*'/iu, /'\s*(?:=|<>|!=)\s*(?:\w+\.)?status\b/iu];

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
 * Whether the static text of a template compares a status with a literal.
 */
const comparesStatusLiteral = (template: ESTree.TemplateLiteral): boolean => {
  return Array.some(template.quasis, ({ value }) => {
    return Array.some(STATUS_LITERALS, (pattern) => {
      return pattern.test(value.raw);
    });
  });
};

/**
 * Reports a `sql` template that compares a `status` column with a quoted literal. Which stored status a save may
 * replace is the transition table's to say (`predecessorsOf` of the Site's `generation-transitions.ts`, bound with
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
        'A SQL statement does not spell a stored status: select rows that were not deleted with `liveGenerationRows(sql)` (`src/shared/api/database/live-generation-rows.ts`), and bind any other status from the model, such as the statuses a save may replace (`predecessorsOf`, with `sql.in`).',
    },
    type: 'problem',
  },
});
