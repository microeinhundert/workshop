import { Array, Function, Match, Option, pipe } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { identifierName } from '../../shared/lib/identifier-name.ts';
import { memberName } from '../../shared/lib/member-name.ts';
import { isNodeOfType, isStringLiteral } from '../../shared/lib/node-types.ts';
import { packageAndGlobalReferences, referencePath, type References } from '../../shared/lib/references.ts';
import { returnedExpression } from '../../shared/lib/returned-expressions.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The fields that tell the cases of a union apart by a name of their own, in Effect, the syntax tree and GraphQL.
 */
const CASE_FIELDS = ['__typename', '_tag', 'type'];

/**
 * The path of a guard of `Predicate`, such as `Predicate.isTagged`.
 */
const PREDICATE_GUARD = /^Predicate\.is[A-Z]/u;

/**
 * Whether a field tells the cases of a union apart.
 */
const isCaseName = (name: string): boolean => {
  return Array.contains(CASE_FIELDS, name);
};

/**
 * Whether a node is one of the function's parameters.
 */
const isParameter = (parameters: readonly string[], node: ESTree.Node): boolean => {
  return Option.exists(identifierName(node), (name) => {
    return Array.contains(parameters, name);
  });
};

/**
 * Whether a node reads the field that tells which case a parameter is: `node.type`.
 */
const isCaseField = (parameters: readonly string[], node: ESTree.Node): boolean => {
  return pipe(
    Option.liftPredicate(node, isNodeOfType('MemberExpression')),
    Option.filter(({ object }) => {
      return isParameter(parameters, object);
    }),
    Option.flatMap(memberName),
    Option.exists(isCaseName),
  );
};

/**
 * Whether a callee is a guard for a case of a union or for the shape
 * of a value: `StageRun.guards.Running`, `Predicate.isTagged`.
 */
const isGuard = (references: References, callee: ESTree.Node): boolean => {
  if (
    Option.exists(referencePath(references, callee), (path) => {
      return PREDICATE_GUARD.test(path);
    })
  ) {
    return true;
  }

  return pipe(
    Option.liftPredicate(callee, isNodeOfType('MemberExpression')),
    Option.flatMap(({ object }) => {
      return Option.liftPredicate(object, isNodeOfType('MemberExpression'));
    }),
    Option.flatMap(memberName),
    Option.contains('guards'),
  );
};

/**
 * Whether an expression says only which case a parameter is: one test of its case, or several joined with `||`. The
 * negation of a guard is none, since a guard with a further condition does not rule the case out.
 */
const tellsCase = (references: References, parameters: readonly string[], expression: ESTree.Node): boolean => {
  return Match.value(unwrapSyntax(expression)).pipe(
    Match.discriminator('type')('BinaryExpression', ({ left, operator, right }) => {
      if (operator !== '===') {
        return false;
      }

      return isStringLiteral(right) && isCaseField(parameters, left);
    }),
    Match.discriminator('type')('CallExpression', ({ arguments: given, callee }) => {
      return (
        isGuard(references, callee) &&
        Option.exists(Array.head(given), (value) => {
          return isParameter(parameters, value);
        })
      );
    }),
    Match.discriminator('type')('LogicalExpression', ({ left, operator, right }) => {
      if (operator !== '||') {
        return false;
      }

      return tellsCase(references, parameters, left) && tellsCase(references, parameters, right);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Reports the `boolean` a function declares to return where what it returns is a guard for one of its parameters.
 */
const reportHiddenGuard = (context: Context, references: References) => {
  return (fn: ESTree.ArrowFunctionExpression | ESTree.Function): void => {
    const { returnType } = fn;

    if (returnType?.typeAnnotation.type !== 'TSBooleanKeyword') {
      return;
    }

    const parameters = Array.getSomes(Array.map(fn.params, identifierName));

    const isHidden = Option.exists(returnedExpression(fn), (expression) => {
      return tellsCase(references, parameters, expression);
    });

    if (!isHidden) {
      return;
    }

    context.report({
      messageId: 'hiddenGuard',
      node: returnType,
    });
  };
};

/**
 * Bans `: boolean` on a function that says only which case a parameter is (`node.type === 'Literal'`,
 * `StageRun.guards.Running(run)`, `Predicate.isTagged(part, 'Literal')`, and `||` between these): the compiler infers a
 * type guard for it, which the annotation hides, so that every caller has to test the case again.
 */
export const noHiddenGuard = defineRule({
  create: (context) => {
    const report = reportHiddenGuard(context, packageAndGlobalReferences(context.sourceCode, 'effect'));

    return {
      ArrowFunctionExpression: report,
      FunctionDeclaration: report,
      FunctionExpression: report,
    };
  },
  meta: {
    docs: {
      description: 'Disallow `: boolean` on a function that only tells which case a parameter is, since it hides the type guard the compiler infers.',
    },
    messages: {
      hiddenGuard: 'This function only tells which case its parameter is, and `: boolean` hides that from its callers. Leave the return type out, so that the compiler infers the type guard, or write it: `value is Case`.',
    },
    type: 'suggestion',
  },
});
