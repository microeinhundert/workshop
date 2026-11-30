import { Array, Option } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { isReferenceTo, packageAndGlobalReferences } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * Requires `Array.sortWith(f, order)` to sort by a derived key, instead of `Array.sort` given an inline
 * `Order.mapInput(order, f)`, in the data-first `Array.sort(items, Order.mapInput(order, f))` and the data-last
 * `Array.sort(Order.mapInput(order, f))` form, which build the order by hand that `sortWith` takes as parts.
 */
export const preferArraySortWith = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        if (!isReferenceTo(references, node.callee, ['Array.sort'])) {
          return;
        }

        const mapsInput = Option.exists(Array.last(node.arguments), (argument) => {
          const order = unwrapSyntax(argument);

          if (order.type !== 'CallExpression') {
            return false;
          }

          return order.arguments.length === 2 && isReferenceTo(references, order.callee, ['Order.mapInput']);
        });

        if (!mapsInput) {
          return;
        }

        context.report({
          messageId: 'arraySortWith',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require `Array.sortWith(f, order)` to sort by a derived key, not `Array.sort` of an inline `Order.mapInput`.',
    },
    messages: {
      arraySortWith: 'Use `Array.sortWith(f, order)` to sort by a derived key, not `Array.sort` given `Order.mapInput(order, f)`.',
    },
    type: 'suggestion',
  },
});
