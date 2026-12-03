import { Array, Match, Option, Tuple } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { arrayMethodTarget, type ArrayMethodTarget } from '../../shared/lib/array-method.ts';
import { effectArrayPasses, PRECEDING_PASS } from '../../shared/lib/effect-array-passes.ts';
import { ARRAY_BY_LOCAL_EVIDENCE, isKnownArray } from '../../shared/lib/known-array.ts';
import { packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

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
 * Reports a native `filter(...).map(...)` or `map(...).filter(...)` chain on a known array.
 */
const checkMethodChain = (context: Context, node: ESTree.CallExpression) => {
  const passes = adjacentPasses(node);

  if (Option.isNone(passes)) {
    return;
  }

  const inner = Tuple.get(passes.value, 0);
  const outer = Tuple.get(passes.value, 1);

  if (!isKnownArray(context.sourceCode, inner.object, ARRAY_BY_LOCAL_EVIDENCE)) {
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
};

/**
 * Reports adjacent Effect `Array.filter` and `Array.map` passes, data-first or as pipe steps; both always build an
 * array, whatever the source.
 */
const checkEffectPasses = (context: Context, references: References, node: ESTree.CallExpression) => {
  Array.forEach(effectArrayPasses(references, node), ({ first, node: reported, second }) => {
    context.report({
      data: {
        first,
        second,
      },
      messageId: 'effectFilterMap',
      node: reported,
    });
  });
};

/**
 * Rejects eager array filter/map pipelines, native method chains on a known array as well as the Effect `Array`
 * data-first and pipe forms; lazy iterator helpers remain allowed.
 */
export const noArrayFilterMap = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        checkMethodChain(context, node);
        checkEffectPasses(context, references, node);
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
      effectFilterMap:
        'Avoid consecutive `Array.{{first}}` and `Array.{{second}}` passes. Run one pass with `Array.filterMap(f)`, where `f` returns a `Result` (`Result.succeed(value)` to keep, `Result.failVoid` to drop, or `Result.liftPredicate`; effect 4 takes no `Option` there), or with `Array.flatMap(…, Option.toArray)` for a function that returns an `Option`, preserving callback ordering, indexes, and filtering semantics.',
    },
    type: 'suggestion',
  },
});
