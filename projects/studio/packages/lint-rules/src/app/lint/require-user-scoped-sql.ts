import { childNodes, type VisitorKeys } from '@microeinhundert/oxlint-config/rule-kit/child-nodes.ts';
import { memberName } from '@microeinhundert/oxlint-config/rule-kit/member-name.ts';
import { ancestorsBelowProgram } from '@microeinhundert/oxlint-config/rule-kit/node-ancestors.ts';
import { type IdentifierNode, isNodeOfType } from '@microeinhundert/oxlint-config/rule-kit/node-types.ts';
import { resolveVariable } from '@microeinhundert/oxlint-config/rule-kit/scope.ts';
import { staticKeyName } from '@microeinhundert/oxlint-config/rule-kit/static-name.ts';
import { Array, Function, Match, Option, pipe, Predicate, String } from 'effect';
import { type Context, defineRule, type ESTree, type SourceCode } from 'vite-plus/lint/plugins';

/**
 * The adapters the rule checks: a feature's `api/sql-*.ts` modules, the ports of one signed-in user.
 */
const USER_ADAPTER = /(?:^|\/)features\/[^/]+\/api\/sql-[^/]+\.ts$/u;

/**
 * The places a statement is scoped to the user by its text: a condition after `WHERE`, the conflict target of an upsert
 * and the column list of an insert. A `SELECT user_id` alone reads the column and scopes nothing.
 */
const SCOPED_TEXT = [/\bWHERE\b[\s\S]*\buser_id\b/iu, /\bON\s+CONFLICT\s*\([^)]*\buser_id\b/iu, /\bINSERT\s+(?:OR\s+\w+\s+)?INTO\s+\w+\s*\([^)]*\buser_id\b/iu];

/**
 * The `RETURNING` clause, which only reads columns of rows already chosen: a `user_id` in it scopes nothing.
 */
const RETURNING_CLAUSE = /\bRETURNING\b[\s\S]*$/iu;

/**
 * The text where `this.userId` scopes a statement: after a `WHERE` that no `RETURNING` follows, or in an insert that
 * names no column list (`INSERT INTO notes ${row}`), whose row is built by an interpolated helper. An insert with a
 * column list is scoped by the text (`user_id` among its columns). `SET owner = ${this.userId} WHERE …` writes the
 * user id and scopes nothing.
 */
const SCOPED_PREFIXES = [/\bWHERE\b(?:(?!\bRETURNING\b)[\s\S])*$/iu, /^\s*(?:INSERT|REPLACE)\b[^(]*$/iu];

/**
 * The start of a whole statement, which a fragment (`is_listed = 1`) lacks.
 */
const STATEMENT_START = /^\s*(?:DELETE|INSERT|REPLACE|SELECT|UPDATE|WITH)\b/iu;

/**
 * The user id of the adapter: the only value that scopes a statement by itself.
 */
const USER_ID = /\bthis\.userId\b/u;

/**
 * The helpers that build a user-scoped condition, by name, for those defined in another module (`generationRowKey` of
 * `generation-row-key.ts`, `liveGeneration` of the generation adapters). A helper defined in the adapter's own module
 * counts when its text names `user_id`.
 */
const SCOPING_HELPERS = ['generationRowKey', 'liveGeneration'];

/**
 * The text of a comment that allows a statement that is not scoped to a user.
 */
const ALLOW_COMMENT = 'studio-allow-unscoped-sql';

/**
 * A statement to check: its static text, the expressions interpolated into it, the static text before each of them and
 * the node to report.
 */
interface Statement {
  readonly expressions: readonly ESTree.Node[];
  readonly isKnown: boolean;
  readonly node: ESTree.Node;
  readonly prefixes: readonly string[];
  readonly text: string;
}

/**
 * Whether a node is the `sql` client: `sql` or `this.sql`.
 */
const isSqlClient = (node: ESTree.Node): boolean => {
  return Match.value(node).pipe(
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
 * The statement of a template: its quasis joined, and its expressions.
 */
const templateStatement = (template: ESTree.TemplateLiteral, node: ESTree.Node): Statement => {
  const quasis = Array.map(template.quasis, ({ value }) => {
    return value.raw;
  });

  return {
    expressions: template.expressions,
    isKnown: true,
    node,
    prefixes: Array.map(template.expressions, (_expression, index) => {
      return Array.join(Array.take(quasis, index + 1), ' ');
    }),
    text: Array.join(quasis, ' '),
  };
};

/**
 * The statement `this.sql.unsafe(text)` runs: a string or a template as written, an empty one for any other argument.
 */
const unsafeStatement = (call: ESTree.CallExpression): Statement => {
  const empty: Statement = {
    expressions: [],
    isKnown: false,
    node: call,
    prefixes: [],
    text: '',
  };

  return pipe(
    Array.head(call.arguments),
    Option.map((argument) => {
      return Match.value(argument).pipe(
        Match.withReturnType<Statement>(),
        Match.discriminator('type')('TemplateLiteral', (template) => {
          return templateStatement(template, call);
        }),
        Match.discriminator('type')('Literal', ({ value }) => {
          return {
            ...empty,
            isKnown: Predicate.isString(value),
            text: Predicate.isString(value) ? value : '',
          };
        }),
        Match.orElse(Function.constant(empty)),
      );
    }),
    Option.getOrElse(Function.constant(empty)),
  );
};

/**
 * The statement a node writes with the `sql` client, if it is one: ``sql`…` ``, ``this.sql`…` `` or
 * `this.sql.unsafe(…)` with a static string; an `unsafe` argument that is not static has no text to check and reads as
 * an empty statement.
 */
const statementOf = (node: ESTree.Node): Option.Option<Statement> => {
  return Match.value(node).pipe(
    Match.withReturnType<Option.Option<Statement>>(),
    Match.discriminator('type')('TaggedTemplateExpression', ({ quasi, tag }) => {
      return Option.liftPredicate(templateStatement(quasi, node), () => {
        return isSqlClient(tag);
      });
    }),
    Match.discriminator('type')('CallExpression', (call) => {
      if (call.callee.type !== 'MemberExpression' || !Option.contains(memberName(call.callee), 'unsafe') || !isSqlClient(call.callee.object)) {
        return Option.none();
      }

      return Option.some(unsafeStatement(call));
    }),
    Match.orElse(Option.none<Statement>),
  );
};

/**
 * The nodes of a subtree, the node first.
 */
const subtree = (node: ESTree.Node, visitorKeys: VisitorKeys): readonly ESTree.Node[] => {
  return Array.prepend(
    Array.flatMap(childNodes(node, visitorKeys), (child) => {
      return subtree(child, visitorKeys);
    }),
    node,
  );
};

/**
 * Whether a function or method of the module names `user_id`: its text does.
 */
const namesUserColumn = (sourceCode: SourceCode, node: ESTree.Node): boolean => {
  return pipe(sourceCode.getText(node), String.includes('user_id'));
};

/**
 * Whether a class member is a method or a property named `name`.
 */
const isNamedMember = (member: ESTree.Node, name: string): boolean => {
  if (member.type !== 'MethodDefinition' && member.type !== 'PropertyDefinition') {
    return false;
  }

  return Option.contains(staticKeyName(member), name);
};

/**
 * Whether the class around a node has a member named `name` whose text names `user_id`.
 */
const classMemberNamesUserColumn = (sourceCode: SourceCode, node: ESTree.Node, name: string): boolean => {
  return pipe(
    ancestorsBelowProgram(node),
    Array.findFirst(isNodeOfType('ClassBody')),
    Option.exists((body) => {
      return Array.some(body.body, (member) => {
        return isNamedMember(member, name) && namesUserColumn(sourceCode, member);
      });
    }),
  );
};

/**
 * Whether a helper called with the adapter, `helper(this, …)`, builds a scoped condition: it is on the list, or defined
 * in this module with `user_id` in its text.
 */
const helperScopes = (sourceCode: SourceCode, callee: IdentifierNode): boolean => {
  if (Array.contains(SCOPING_HELPERS, callee.name)) {
    return true;
  }

  return Option.exists(resolveVariable(sourceCode, callee), (variable) => {
    return Array.some(variable.defs, (definition) => {
      return definition.type !== 'ImportBinding' && namesUserColumn(sourceCode, definition.node);
    });
  });
};

/**
 * Whether an argument is `this`.
 */
const isThis = (argument: ESTree.Node): boolean => {
  return argument.type === 'ThisExpression';
};

/**
 * Whether a method read from `this` builds a scoped condition: it is on the list, or names `user_id`.
 */
const isScopingMethod = (sourceCode: SourceCode, call: ESTree.CallExpression, member: ESTree.MemberExpression): boolean => {
  return Option.exists(memberName(member), (name) => {
    return Array.contains(SCOPING_HELPERS, name) || classMemberNamesUserColumn(sourceCode, call, name);
  });
};

/**
 * Whether a call builds a scoped condition from the adapter: `helper(this, …)` of a scoping helper, or `this.method(…)`
 * of a method that is on the list or names `user_id`.
 */
const isScopingCall = (sourceCode: SourceCode, call: ESTree.CallExpression): boolean => {
  const { callee } = call;

  return Match.value(callee).pipe(
    Match.discriminator('type')('Identifier', (helper) => {
      return Array.some(call.arguments, isThis) && helperScopes(sourceCode, helper);
    }),
    Match.discriminator('type')('MemberExpression', (member) => {
      return member.object.type === 'ThisExpression' && isScopingMethod(sourceCode, call, member);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether an interpolated expression scopes the statement: it reads `this.userId` where that scopes (see
 * `SCOPED_PREFIXES`; `prefix` is the text before it), or builds a scoped condition.
 */
const expressionScopes = (sourceCode: SourceCode, expression: ESTree.Node, prefix: string): boolean => {
  const readsScopedUserId =
    USER_ID.test(sourceCode.getText(expression)) &&
    Array.some(SCOPED_PREFIXES, (pattern) => {
      return pattern.test(prefix);
    });

  if (readsScopedUserId) {
    return true;
  }

  return Array.some(subtree(expression, sourceCode.visitorKeys), (node) => {
    return node.type === 'CallExpression' && isScopingCall(sourceCode, node);
  });
};

/**
 * Whether a statement is scoped to the user: its text scopes it, or an expression interpolated into it does.
 */
const isScoped = (sourceCode: SourceCode, { expressions, isKnown, prefixes, text }: Statement): boolean => {
  if (!isKnown) {
    return false;
  }

  const scopedText = pipe(text, String.replace(RETURNING_CLAUSE, ''));

  if (
    Array.some(SCOPED_TEXT, (pattern) => {
      return pattern.test(scopedText);
    })
  ) {
    return true;
  }

  return Array.some(expressions, (expression, index) => {
    return expressionScopes(sourceCode, expression, Option.getOrElse(Array.get(prefixes, index), Function.constant('')));
  });
};

/**
 * The statement of the code a node sits in: the nearest ancestor whose parent is a block, a class body or the program,
 * so that a comment above a class allows no statement of it.
 */
const enclosingStatement = (node: ESTree.Node): ESTree.Node => {
  const { parent } = node;

  if (Predicate.isNull(parent) || parent.type === 'BlockStatement' || parent.type === 'ClassBody' || parent.type === 'Program') {
    return node;
  }

  return enclosingStatement(parent);
};

/**
 * Whether a comment before the statement of a node allows a statement without a user scope.
 */
const isAllowed = (sourceCode: SourceCode, node: ESTree.Node): boolean => {
  return Array.some(sourceCode.getCommentsBefore(enclosingStatement(node)), ({ value }) => {
    return pipe(value, String.includes(ALLOW_COMMENT));
  });
};

/**
 * Reports a statement that is no scoped, whole statement, unless a comment allows it.
 */
const check = (context: Context, node: ESTree.Node) => {
  const statement = statementOf(node);

  if (Option.isNone(statement) || (statement.value.isKnown && !STATEMENT_START.test(statement.value.text))) {
    return;
  }

  if (isScoped(context.sourceCode, statement.value) || isAllowed(context.sourceCode, node)) {
    return;
  }

  context.report({
    messageId: 'unscopedSql',
    node,
  });
};

/**
 * Requires every `sql` statement of a per-user adapter (`features/<feature>/api/sql-*.ts`), written with the `sql` tag
 * or `sql.unsafe`, to be scoped to the signed-in user:
 *
 * - its text has `user_id` in a `WHERE` condition, the conflict target of an upsert or the column list of an insert (a
 *   `SELECT user_id` alone is no scope, nor is one in `RETURNING`);
 * - or an expression interpolated into it reads `this.userId` in the `WHERE` condition or in the row of an insert
 *   without a column list (`${this.userId}`; `${input.userId}` is another value, and `SET owner = ${this.userId}`
 *   scopes nothing), or calls a helper that builds the condition from the adapter: `helper(this, …)` or
 *   `this.method(…)`, where the helper or method names `user_id` or is on the list of scoping helpers
 *   (`generationRowKey`, `liveGeneration`).
 *
 * A module that never reads `this.userId` is no per-user adapter and is not checked. A statement whose scope lies
 * elsewhere or that is global on purpose carries the comment `studio-allow-unscoped-sql: <reason>` before its own
 * statement; a comment above a class allows none of its members.
 */
export const requireUserScopedSql = defineRule({
  create: (context) => {
    const isUserAdapter = USER_ADAPTER.test(pipe(context.filename, String.replaceAll('\\', '/'))) && pipe(context.sourceCode.text, String.includes('this.userId'));

    if (!isUserAdapter) {
      return {};
    }

    return {
      CallExpression: (node) => {
        check(context, node);
      },
      TaggedTemplateExpression: (node) => {
        check(context, node);
      },
    };
  },
  meta: {
    docs: {
      description: 'Require every SQL statement of a per-user adapter to be scoped to the signed-in user.',
    },
    messages: {
      unscopedSql:
        "A statement of a per-user adapter is scoped to the signed-in user: name `user_id` in its `WHERE` condition, its `ON CONFLICT` target or its insert's column list, or interpolate the adapter's `this.userId` or a helper that builds the condition from `this`. A statement whose scope lies elsewhere (a row built with the user id, a global statement) carries the comment `studio-allow-unscoped-sql: <reason>` before its statement.",
    },
    type: 'problem',
  },
});
