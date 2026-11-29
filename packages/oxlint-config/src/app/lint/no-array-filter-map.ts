import { Match, Option, Tuple } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { arrayMethodTarget, type ArrayMethodTarget, isKnownArrayExpression } from '../../shared/lib/array-method.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * Array method that must not directly precede each of the eager passes `filter` and `map`.
 */
const PRECEDING_PASS = {
  filter: 'map',
  map: 'filter',
};

/**
 * The adjacent eager passes of a `filter(...).map(...)` or `map(...).filter(...)` chain, inner pass first.
 */
const adjacentPasses = (call: ESTree.CallExpression): Option.Option<readonly [ArrayMethodTarget, ArrayMethodTarget]> => {
  const outer = arrayMethodTarget(call.callee);

  if (Option.isNone(outer) || (outer.value.name !== 'map' && outer.value.name !== 'filter')) {
    return Option.none();
  }

  const expectedInnerName = PRECEDING_PASS[outer.value.name];
  const outerPass = outer.value;

  return Match.value(unwrapSyntax(outerPass.object)).pipe(
    Match.discriminator('type')('CallExpression', (innerCall) => {
      return Option.map(
        Option.filter(arrayMethodTarget(innerCall.callee), (inner) => {
          return inner.name === expectedInnerName;
        }),
        (inner) => {
          return Tuple.make(inner, outerPass);
        },
      );
    }),
    Match.orElse(Option.none<readonly [ArrayMethodTarget, ArrayMethodTarget]>),
  );
};

/**
 * Rejects eager array filter/map pipelines; lazy iterator helpers remain allowed.
 */
export const noArrayFilterMap = defineRule({
  create: (context) => {
    return {
      CallExpression: (node) => {
        const passes = adjacentPasses(node);

        if (Option.isNone(passes)) {
          return;
        }

        const inner = Tuple.get(passes.value, 0);
        const outer = Tuple.get(passes.value, 1);

        if (!isKnownArrayExpression(context.sourceCode, inner.object)) {
          return;
        }

        context.report({
          data: {
            first: inner.name,
            second: outer.name,
          },
          messageId: 'arrayFilterMap',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow adjacent array filter/map passes in favor of lazy iterator helpers or a single transformation.',
    },
    messages: {
      arrayFilterMap:
        'Avoid consecutive array `{{first}}` and `{{second}}` passes. Prefer `.values().{{first}}(...).{{second}}(...).toArray()` where iterator helpers are supported, or a single `flatMap`/mutating reducer. Preserve callback ordering, indexes, and filtering semantics.',
    },
    type: 'suggestion',
  },
});
