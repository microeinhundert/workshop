import { Array, Match, Option, pipe, Record, Tuple } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { arrayMethodTarget, type ArrayMethodTarget } from '../../shared/lib/array-method.ts';
import { ARRAY_BY_LOCAL_EVIDENCE, isKnownArray } from '../../shared/lib/effect/known-array.ts';
import { isPipeCall } from '../../shared/lib/effect/pipe-calls.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { packageAndGlobalReferences, referencePath, type References } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The Effect `Array` passes that must not directly follow each other, by the path that reaches them.
 */
const EFFECT_PASSES: {
  readonly [key: string]: 'filter' | 'map';
} = {
  'Array.filter': 'filter',
  'Array.map': 'map',
};

/**
 * Array pass that must not directly precede each of the passes `filter` and `map`.
 */
const PRECEDING_PASS = {
  filter: 'map',
  map: 'filter',
};

/**
 * Two adjacent passes, the first one run first, and the node a report points at.
 */
interface AdjacentPasses {
  readonly first: string;
  readonly node: ESTree.Node;
  readonly second: string;
}

/**
 * The name (`filter` or `map`) of the Effect `Array` pass a node calls with the given number of arguments: two for
 * the data-first form, one for a pipe step.
 */
const effectPass = (references: References, node: ESTree.Node, arity: number): Option.Option<'filter' | 'map'> => {
  return pipe(
    Option.liftPredicate(node, isNodeOfType('CallExpression')),
    Option.filter((call) => {
      return call.arguments.length === arity;
    }),
    Option.flatMap((call) => {
      return referencePath(references, call.callee);
    }),
    Option.flatMap((path) => {
      return Record.get<string, 'filter' | 'map'>(EFFECT_PASSES, path);
    }),
  );
};

/**
 * The passes when a first pass directly precedes a second one of the other kind.
 */
const followingPasses = (first: Option.Option<'filter' | 'map'>, second: Option.Option<'filter' | 'map'>, node: ESTree.Node): Option.Option<AdjacentPasses> => {
  return Option.flatMap(Option.all([first, second]), ([firstName, secondName]) => {
    return Option.as(
      Option.liftPredicate(firstName, (name) => {
        return PRECEDING_PASS[secondName] === name;
      }),
      {
        first: firstName,
        node,
        second: secondName,
      },
    );
  });
};

/**
 * The passes of a data-first `Array.map(Array.filter(xs, p), f)` or `Array.filter(Array.map(xs, f), p)`.
 */
const dataFirstPasses = (references: References, call: ESTree.CallExpression): Option.Option<AdjacentPasses> => {
  return Option.flatMap(Array.head(call.arguments), (source) => {
    return followingPasses(effectPass(references, source, 2), effectPass(references, call, 2), call);
  });
};

/**
 * The adjacent `Array.filter(p)` and `Array.map(f)` steps of a `pipe(xs, …)` or `xs.pipe(…)` call.
 */
const pipePasses = (references: References, call: ESTree.CallExpression): readonly AdjacentPasses[] => {
  if (!isPipeCall(references, call)) {
    return [];
  }

  return Array.flatMap(Array.drop(call.arguments, 1), (second, index) => {
    const first = Option.flatMap(Array.get(call.arguments, index), (step) => {
      return effectPass(references, step, 1);
    });

    return Option.toArray(followingPasses(first, effectPass(references, second, 1), second));
  });
};

/**
 * Every pair of adjacent Effect `Array.filter` and `Array.map` passes a call runs, in data-first or pipe form.
 */
const effectArrayPasses = (references: References, call: ESTree.CallExpression): readonly AdjacentPasses[] => {
  return Array.appendAll(Option.toArray(dataFirstPasses(references, call)), pipePasses(references, call));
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
