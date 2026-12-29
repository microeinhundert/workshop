import { Array, Function, Option, pipe, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { identifierName } from '../../shared/lib/identifier-name.ts';
import { type IdentifierNode, isNodeOfType } from '../../shared/lib/node-types.ts';
import { globalReferences, isReferenceTo, type References } from '../../shared/lib/references.ts';
import { returnedExpression } from '../../shared/lib/returned-expressions.ts';
import { soleParameter } from '../../shared/lib/sole-parameters.ts';

/**
 * The global constructors that convert the one value they are called with.
 */
const CONVERSIONS = ['BigInt', 'Boolean', 'Number', 'String'];

/**
 * Whether a parameter may be left out (`size?`): the function then converts
 * `undefined`, where the constructor called with no argument gives an empty text or 0.
 */
const isOptional: Predicate.Predicate<IdentifierNode> = ({ optional }) => {
  return Predicate.isTruthy(optional);
};

/**
 * Whether a parameter is annotated, which may be all that gives the function's input a type.
 */
const isAnnotated: Predicate.Predicate<IdentifierNode> = ({ typeAnnotation }) => {
  return Predicate.isNotNullish(typeAnnotation);
};

/**
 * Whether the first parameter of an arrow function is a plain name for which the test holds.
 */
const hasParameter = (node: ESTree.ArrowFunctionExpression, test: Predicate.Predicate<IdentifierNode>): boolean => {
  return pipe(Array.head<ESTree.Node>(node.params), Option.filter(isNodeOfType('Identifier')), Option.exists(test));
};

/**
 * The constructor an arrow function without a name does nothing but call with
 * its one parameter, written as the export of Effect's module (`String.String`).
 */
const calledConstructor = (globals: References, node: ESTree.ArrowFunctionExpression): Option.Option<ESTree.MemberExpression> => {
  return pipe(
    Option.all({
      call: pipe(returnedExpression(node), Option.filter(isNodeOfType('CallExpression'))),
      parameter: soleParameter(node),
    }),
    Option.filter(() => {
      return node.parent.type !== 'VariableDeclarator' && !hasParameter(node, isOptional);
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
 * `String` and does not know the export, and `house/no-thin-wrapper` reports one that has a name of its own. A function
 * with an annotated parameter is reported without a fix: the constructor takes any value, and nothing else may give the
 * input its type. One whose parameter may be left out is not reported, since the constructor gives another value there.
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
            const isTyped = hasParameter(node, isAnnotated);

            context.report({
              data: {
                constructor,
              },
              fix: (fixer) => {
                if (isTyped) {
                  return null;
                }

                return fixer.replaceText(node, constructor);
              },
              messageId: isTyped ? 'typedCallback' : 'constructorCallback',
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
      typedCallback:
        'This function only calls `{{constructor}}`. Pass `{{constructor}}` itself, which takes any value: where the annotation of the parameter is all that gives the input its type, declare the type of the function where it stands (`readonly format: (size: number) => string = {{constructor}}`).',
    },
    type: 'suggestion',
  },
});
