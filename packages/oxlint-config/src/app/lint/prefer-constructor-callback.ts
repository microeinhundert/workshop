import { Function, Option, pipe, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { identifierName } from '../../shared/lib/effect-source-scope.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { returnedExpression, soleParameter } from '../../shared/lib/predicate-lambdas.ts';
import { globalReferences, isReferenceTo, type References } from '../../shared/lib/references.ts';

/**
 * The global constructors that convert the one value they are called with.
 */
const CONVERSIONS = ['BigInt', 'Boolean', 'Number', 'String'];

/**
 * The constructor an arrow function without a name does nothing but call with its one parameter, written as the export
 * of Effect's module (`String.String`).
 */
const calledConstructor = (globals: References, node: ESTree.ArrowFunctionExpression): Option.Option<ESTree.MemberExpression> => {
  return pipe(
    Option.all({
      call: pipe(returnedExpression(node), Option.filter(isNodeOfType('CallExpression'))),
      parameter: soleParameter(node),
    }),
    Option.filter(() => {
      return node.parent.type !== 'VariableDeclarator';
    }),
    Option.filter(({ call, parameter }) => {
      return Predicate.isTupleOf(call.arguments, 1) && Option.contains(identifierName(call.arguments[0]), parameter);
    }),
    Option.map(({ call }) => {
      return call.callee;
    }),
    Option.filter(isNodeOfType('MemberExpression')),
    Option.filter((callee) => {
      return isReferenceTo(globals, callee, CONVERSIONS);
    }),
  );
};

/**
 * Requires a global constructor itself in place of a function that only calls it with its one parameter, where the
 * constructor is written as the module of Effect that shadows it exports it: `Array.map(sizes, String.String)`, not
 * `(size) => String.String(size)`. `unicorn/prefer-native-coercion-functions` reports the same function around the bare
 * `String` and does not know the export, and `house/no-thin-wrapper` reports one that has a name of its own.
 */
export const preferConstructorCallback = defineRule({
  create: (context) => {
    const globals = globalReferences(context.sourceCode);

    return {
      ArrowFunctionExpression: (node) => {
        Option.match(calledConstructor(globals, node), {
          onNone: Function.constVoid,
          onSome: (callee) => {
            const constructor = context.sourceCode.getText(callee);

            context.report({
              data: {
                constructor,
              },
              fix: (fixer) => {
                return fixer.replaceText(node, constructor);
              },
              messageId: 'constructorCallback',
              node,
            });
          },
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require a global constructor of an Effect module (`String.String`) itself, not a function that only calls it.',
    },
    fixable: 'code',
    messages: {
      constructorCallback: 'This function only calls `{{constructor}}`. Pass `{{constructor}}` itself.',
    },
    type: 'suggestion',
  },
});
