import { Array, Function, Match, Option, pipe, Predicate, String } from 'effect';
import { defineRule, type ESTree, type SourceCode } from 'vite-plus/lint/plugins';

import { memberName } from '../../shared/lib/member-name.ts';

/**
 * The adapters the rule checks: a feature's `api/sql-*.ts` modules, the ports of one signed-in user.
 */
const USER_ADAPTER = /(?:^|\/)features\/[^/]+\/api\/sql-[^/]+\.ts$/u;

/**
 * The column that scopes a statement to the signed-in user.
 */
const USER_COLUMN = /\buser_id\b/u;

/**
 * The start of a whole statement, which a fragment (`is_listed = 1`) lacks.
 */
const STATEMENT_START = /^\s*(?:DELETE|INSERT|REPLACE|SELECT|UPDATE|WITH)\b/iu;

/**
 * What scopes a statement to the user without spelling the column: the user id (`${this.userId}`, `${row.userId}`), or
 * `this` handed to a helper (`generationRowKey(this, ref)`) or a method of the adapter (`${this.liveGeneration(mark)}`),
 * which build the scoped condition.
 */
const SCOPING_EXPRESSION = /userId|\(this[,)]|this\.(?!sql\b)\w+\(/u;

/**
 * The text of a comment that allows a statement that is not scoped to a user.
 */
const ALLOW_COMMENT = 'studio-allow-unscoped-sql';

/**
 * Whether a tag is the `sql` client: `sql` or `this.sql`.
 */
const isSqlTag = (tag: ESTree.Node): boolean => {
  return Match.value(tag).pipe(
    Match.discriminator('type')('Identifier', ({ name }) => {
      return name === 'sql';
    }),
    Match.discriminator('type')('MemberExpression', (member) => {
      return member.object.type === 'ThisExpression' && Option.contains(memberName(member), 'sql');
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The statement a node sits in: the nearest ancestor whose parent is a block or the program.
 */
const statementOf = (node: ESTree.Node): ESTree.Node => {
  const { parent } = node;

  if (Predicate.isNull(parent) || parent.type === 'BlockStatement' || parent.type === 'Program') {
    return node;
  }

  return statementOf(parent);
};

/**
 * Whether a comment before the statement of a node allows a statement without a user scope.
 */
const isAllowed = (sourceCode: SourceCode, node: ESTree.Node): boolean => {
  return Array.some(sourceCode.getCommentsBefore(statementOf(node)), ({ value }) => {
    return pipe(value, String.includes(ALLOW_COMMENT));
  });
};

/**
 * Requires every `sql` statement of a per-user adapter (`features/<feature>/api/sql-*.ts`) to name `user_id` in its
 * text, as `WHERE user_id = ${this.userId}` or an insert of the column, or to build its scope with the user id or with a
 * helper the adapter hands `this` to: a statement that drops the scope reads or
 * writes another user's rows. A module that never reads `this.userId` is no per-user adapter and is not checked. A
 * statement whose scope lies elsewhere or that is global on purpose carries the comment `studio-allow-unscoped-sql: <reason>` before its statement.
 */
export const requireUserScopedSql = defineRule({
  create: (context) => {
    const isUserAdapter = USER_ADAPTER.test(pipe(context.filename, String.replaceAll('\\', '/'))) && pipe(context.sourceCode.text, String.includes('this.userId'));

    if (!isUserAdapter) {
      return {};
    }

    return {
      TaggedTemplateExpression: (node) => {
        const statement = Array.join(
          Array.map(node.quasi.quasis, ({ value }) => {
            return value.raw;
          }),
          ' ',
        );

        const written = context.sourceCode.getText(node.quasi);

        if (!isSqlTag(node.tag) || !STATEMENT_START.test(statement) || USER_COLUMN.test(statement) || SCOPING_EXPRESSION.test(written) || isAllowed(context.sourceCode, node)) {
          return;
        }

        context.report({
          messageId: 'unscopedSql',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require every SQL statement of a per-user adapter to name user_id.',
    },
    messages: {
      unscopedSql:
        "A statement of a per-user adapter is scoped to the signed-in user: name `user_id` (a `WHERE user_id = …` condition on the adapter's `userId`, or an insert of it). A statement whose scope lies elsewhere (a row built with the user id, a global statement) carries the comment `studio-allow-unscoped-sql: <reason>` before its statement.",
    },
    type: 'problem',
  },
});
