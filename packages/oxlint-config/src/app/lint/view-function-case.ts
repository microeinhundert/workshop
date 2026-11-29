import { Function, Option, pipe, Predicate, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import type { FunctionLike } from '../../shared/lib/local-definitions.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { CAPITAL_CASE, isViewFunction } from '../../shared/lib/view-functions.ts';

/**
 * Whether a value is an arrow function or a function expression.
 */
const isFunctionValue = pipe(isNodeOfType('ArrowFunctionExpression'), Predicate.or(isNodeOfType('FunctionExpression')));

/**
 * The function a top-level declarator binds, when it binds one under a plain name.
 */
const boundFunction = (declarator: ESTree.VariableDeclarator): Option.Option<FunctionLike> => {
  return Option.filter(Option.fromNullishOr(declarator.init), (value): value is FunctionLike => {
    return declarator.id.type === 'Identifier' && isFunctionValue(value);
  });
};

/**
 * Requires a view function, one that takes the builders `h` first and returns one view, to be named in CapitalCase like
 * a component, as Effect UI asks: `Card(h, …)`, never `card(h, …)`. A helper that returns a list of children or a
 * function stays in camelCase.
 */
export const viewFunctionCase = defineRule({
  create: (context) => {
    /**
     * Reports a view function whose name does not start with a capital.
     */
    const check = (name: ESTree.Node | null | undefined, fn: FunctionLike) => {
      if (name?.type !== 'Identifier' || CAPITAL_CASE.test(name.name) || !isViewFunction(fn)) {
        return;
      }

      context.report({
        data: {
          name: name.name,
          suggestion: String.capitalize(name.name),
        },
        messageId: 'camelCaseView',
        node: name,
      });
    };

    return {
      FunctionDeclaration: (node) => {
        check(node.id, node);
      },
      VariableDeclarator: (node) => {
        Option.match(boundFunction(node), {
          onNone: Function.constVoid,
          onSome: (fn) => {
            check(node.id, fn);
          },
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require Effect UI view functions to be named in CapitalCase, like components.',
    },
    messages: {
      camelCaseView: '`{{name}}` takes `h` and returns a view. Name it in CapitalCase, like a component: `{{suggestion}}`.',
    },
    type: 'suggestion',
  },
});
