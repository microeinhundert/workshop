import { Array, Option, pipe } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isKeyOf } from './key-of.ts';
import { isNodeOfType } from './node-types.ts';
import { isPipeCall } from './pipe-calls.ts';
import { referencePath, type References } from './references.ts';

/**
 * The Effect `Array` passes that must not directly follow each other, by the path that reaches them.
 */
const EFFECT_PASSES = {
  'Array.filter': 'filter',
  'Array.map': 'map',
} satisfies {
  readonly [key: string]: 'filter' | 'map';
};

/**
 * Array pass that must not directly precede each of the passes `filter` and `map`.
 */
export const PRECEDING_PASS = {
  filter: 'map',
  map: 'filter',
};

/**
 * Two adjacent passes, the first one run first, and the node a report points at.
 */
export interface AdjacentPasses {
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
      return Option.map(Option.liftPredicate(path, isKeyOf(EFFECT_PASSES)), (known) => {
        return EFFECT_PASSES[known];
      });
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
export const effectArrayPasses = (references: References, call: ESTree.CallExpression): readonly AdjacentPasses[] => {
  return Array.appendAll(Option.toArray(dataFirstPasses(references, call)), pipePasses(references, call));
};
