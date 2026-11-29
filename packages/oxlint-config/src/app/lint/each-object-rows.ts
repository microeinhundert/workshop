import { Array, Function, Match, Option, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { stableConstInitializer } from '../../shared/lib/local-definitions.ts';
import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { resolveVariable } from '../../shared/lib/scope.ts';
import { unwrapTypedExpression } from '../../shared/lib/typed-wrappers.ts';
import { isVitestIt, type VitestReferences, vitestReferences } from '../../shared/lib/vitest-testers.ts';

/**
 * Whether a callee registers a table of cases on the `it` of `@effect/vitest`: `it.each` or the `each` of one of its
 * runners (`it.effect.each`, `it.live.each`).
 */
const isTableCallee = (references: VitestReferences, callee: ESTree.Expression): boolean => {
  if (callee.type !== 'MemberExpression' || !isMemberNamed(callee, 'each')) {
    return false;
  }

  const { object } = callee;

  return isVitestIt(references, object) || (object.type === 'MemberExpression' && isVitestIt(references, object.object));
};

/**
 * The array a table argument writes, inline or as the initializer of a constant of the module.
 */
const tableArray = (references: VitestReferences, table: ESTree.Expression): Option.Option<ESTree.ArrayExpression> => {
  const unwrapped = unwrapTypedExpression(table);

  return Match.value(unwrapped).pipe(
    Match.discriminator('type')('ArrayExpression', (array) => {
      return Option.some(array);
    }),
    Match.discriminator('type')('Identifier', (identifier) => {
      return Option.flatMap(Option.flatMap(resolveVariable(references.sourceCode, identifier), stableConstInitializer), (initializer) => {
        return Option.filter(Option.some(unwrapTypedExpression(initializer)), (expression): expression is ESTree.ArrayExpression => {
          return expression.type === 'ArrayExpression';
        });
      });
    }),
    Match.orElse(Option.none<ESTree.ArrayExpression>),
  );
};

/**
 * Whether a row of a table is written as anything but an object literal; a hole or a spread row is not inspected.
 */
const isNonObjectRow = (row: ESTree.ArrayExpression['elements'][number]): row is ESTree.Expression => {
  return Predicate.isNotNull(row) && row.type !== 'ObjectExpression' && row.type !== 'SpreadElement';
};

/**
 * Requires the rows of an `it.each` or `it.effect.each` table to be object literals, so each case names its inputs and
 * expectation (`{ status, expected }`), its title reads them as `$status`, and its callback destructures them by name
 * rather than by position.
 */
export const eachObjectRows = defineRule({
  create: (context) => {
    const references = vitestReferences(context.sourceCode);

    return {
      CallExpression: (node) => {
        const [table] = node.arguments;

        if (!isTableCallee(references, node.callee) || Predicate.isUndefined(table) || table.type === 'SpreadElement') {
          return;
        }

        Array.forEach(
          Option.match(tableArray(references, table), {
            onNone: Function.constant([]),
            onSome: (rows) => {
              return Array.filter(rows.elements, isNonObjectRow);
            },
          }),
          (row) => {
            context.report({
              messageId: 'nonObjectRow',
              node: row,
            });
          },
        );
      },
    };
  },
  meta: {
    docs: {
      description: 'Require the rows of an `it.each` or `it.effect.each` table to be object literals.',
    },
    messages: {
      nonObjectRow: "Write this row as an object literal (`{ status: 'failed', expected: … }`), so the case names its inputs, its title reads them as `$status` and its callback destructures them by name.",
    },
    type: 'suggestion',
  },
});
