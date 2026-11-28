import { Array, Option } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { importedPath, packageImports } from '../shared/module-imports.ts';

/**
 * The combinators of a list of predicates that Effect documents for a list known only at run time.
 */
const LIST_COMBINATORS: readonly string[] = ['Predicate.every', 'Predicate.some'];

/**
 * Rejects `Predicate.every([…])` and `Predicate.some([…])` with an array literal: a fixed set of predicates is chained
 * with `Predicate.and` and `Predicate.or`, which also keep the refinement types.
 */
export const noPredicateList = defineRule({
  create: (context) => {
    const imports = packageImports(context.sourceCode.ast, 'effect');

    return {
      CallExpression: (node) => {
        const isListCombinator = Option.exists(importedPath(imports, node.callee), (path) => {
          return Array.contains(LIST_COMBINATORS, path);
        });

        if (!isListCombinator || node.arguments[0]?.type !== 'ArrayExpression') {
          return;
        }

        context.report({
          messageId: 'noPredicateList',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow Predicate.every and Predicate.some over an array literal; chain Predicate.and and Predicate.or.',
    },
    messages: {
      noPredicateList: 'Predicate.every and Predicate.some are for a list known only at run time. Chain a fixed set with `pipe(first, Predicate.and(second), Predicate.and(third))` or `Predicate.or`, which also keep refinement types.',
    },
    type: 'suggestion',
  },
});
