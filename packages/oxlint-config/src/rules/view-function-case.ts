import { Array, Function, Match, Option, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import type { FunctionLike } from '../shared/local-definitions.ts';

/**
 * The name Effect UI fixes for the builders a view function takes first.
 */
const BUILDERS = 'h';

/**
 * A name in CapitalCase: `Card`, `PageHeader`.
 */
const CAPITAL_CASE = /^[A-Z]/u;

/**
 * Whether an expression is one view: a chain of builders started from `h` (`h.div.class(…).children(…)`) or a chain
 * started by a call of a CapitalCase function (`Card(h, …).children(…)`).
 */
const isView = (expression: ESTree.Node | null | undefined): boolean => {
  return Option.exists(Option.fromNullishOr(expression), (node) => {
    return Match.value(node).pipe(
      Match.discriminator('type')('CallExpression', (call) => {
        return (call.callee.type === 'Identifier' && CAPITAL_CASE.test(call.callee.name)) || isView(call.callee);
      }),
      Match.discriminator('type')('MemberExpression', (member) => {
        return (member.object.type === 'Identifier' && member.object.name === BUILDERS) || isView(member.object);
      }),
      Match.orElse(() => {
        return false;
      }),
    );
  });
};

/**
 * The argument of a statement that is a `return`.
 */
const returnArgument = (statement: ESTree.Node): readonly (ESTree.Node | null | undefined)[] => {
  return Match.value(statement).pipe(
    Match.discriminator('type')('ReturnStatement', (returned) => {
      return [returned.argument];
    }),
    Match.orElse(() => {
      return [];
    }),
  );
};

/**
 * The expressions a function returns: its expression body, or the argument of each top-level `return` of its block.
 */
const returned = (fn: FunctionLike): readonly (ESTree.Node | null | undefined)[] => {
  return Match.value(fn.body).pipe(
    Match.when(Match.null, () => {
      return [];
    }),
    Match.discriminator('type')('BlockStatement', (block) => {
      return Array.flatMap(block.body, returnArgument);
    }),
    Match.orElse((expression) => {
      return [expression];
    }),
  );
};

/**
 * Whether a function takes the builders first and returns one view from every `return`.
 */
const isViewFunction = (fn: FunctionLike): boolean => {
  const [first] = fn.params;
  const views = returned(fn);

  return first?.type === 'Identifier' && first.name === BUILDERS && Array.isReadonlyArrayNonEmpty(views) && Array.every(views, isView);
};

/**
 * The function a top-level declarator binds, when it binds one under a plain name.
 */
const boundFunction = (declarator: ESTree.VariableDeclarator): Option.Option<FunctionLike> => {
  return Option.filter(Option.fromNullishOr(declarator.init), (value): value is FunctionLike => {
    return declarator.id.type === 'Identifier' && (value.type === 'ArrowFunctionExpression' || value.type === 'FunctionExpression');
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
