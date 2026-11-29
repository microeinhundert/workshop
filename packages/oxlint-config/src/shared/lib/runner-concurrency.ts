import { Array, Function, Match, Number, Option, Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import type { LiteralNode } from './node-types.ts';
import { isReferenceTo, type References } from './references.ts';
import { staticKeyName } from './static-name.ts';

/**
 * The calls that run what their first argument collects at once when they are given a concurrency that covers every
 * element: `Effect.all` and `Effect.forEach` over effects or streams, `Stream.mergeAll` over streams. A smaller
 * concurrency starts the later elements only when an earlier one ends, which leaves their pipes to fill.
 */
const CONCURRENT_RUNNERS = ['Effect.all', 'Effect.forEach', 'Stream.mergeAll'];

/**
 * The size of a collection the tree does not show in full (it has a spread, or is no collection written out): no literal
 * concurrency covers it, only `'unbounded'`.
 */
const UNKNOWN_SIZE = Infinity;

/**
 * Whether an array element or object member is a spread.
 */
const isSpread = (member: ESTree.Node | null): boolean => {
  return member?.type === 'SpreadElement';
};

/**
 * How many elements a collection written out holds: its array elements or object members; unknown when it has a spread
 * or is no collection.
 */
const sizeOf = (collection: ESTree.Node): number => {
  return Match.value(collection).pipe(
    Match.discriminator('type')('ArrayExpression', ({ elements }) => {
      if (Array.some(elements, isSpread)) {
        return UNKNOWN_SIZE;
      }

      return elements.length;
    }),
    Match.discriminator('type')('ObjectExpression', ({ properties }) => {
      if (Array.some(properties, isSpread)) {
        return UNKNOWN_SIZE;
      }

      return properties.length;
    }),
    Match.orElse(Function.constant(UNKNOWN_SIZE)),
  );
};

/**
 * Whether a literal is a concurrency that runs `size` elements at once: `'unbounded'`, or a number of at least `size`
 * (and two).
 */
const isManyAtOnce = (literal: LiteralNode['value'], size: number): boolean => {
  return Match.value(literal).pipe(
    Match.when('unbounded', Function.constTrue),
    Match.when(Predicate.isNumber, (count) => {
      return count >= Number.max(size, 2);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a node is a literal that is a concurrency that runs `size` elements at once.
 */
const isManyAtOnceNode = (node: ESTree.Node, size: number): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('Literal', ({ value }) => {
      return isManyAtOnce(value, size);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether an object member is the option `concurrency` with a concurrency that runs `size` elements at once.
 */
const isConcurrencyOption = (member: ESTree.ObjectExpression['properties'][number], size: number): boolean => {
  return Match.value(member).pipe(
    Match.discriminator('type')('Property', (property) => {
      return Option.contains(staticKeyName(property), 'concurrency') && isManyAtOnceNode(property.value, size);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether an argument is an object of options that sets a concurrency that runs `size` elements at once.
 */
const setsConcurrencyIn = (argument: ESTree.Argument, size: number): boolean => {
  return Match.value(argument).pipe(
    Match.discriminator('type')('ObjectExpression', ({ properties }) => {
      return Array.some(properties, (member) => {
        return isConcurrencyOption(member, size);
      });
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether one of the arguments is an object of options that sets a concurrency that runs `size` elements at once.
 */
const setsConcurrency = (options: readonly ESTree.Argument[], size: number): boolean => {
  return Array.some(options, (argument) => {
    return setsConcurrencyIn(argument, size);
  });
};

/**
 * Whether a pipeline step is a concurrent runner that sets a concurrency that runs every element of the `collection` it
 * takes from its pipeline at once: `Effect.forEach(collect, { concurrency: 2 })`.
 */
export const stepRunsAtOnce = (references: References, step: ESTree.CallExpression, collection: ESTree.Node): boolean => {
  return isReferenceTo(references, step.callee, CONCURRENT_RUNNERS) && setsConcurrency(step.arguments, sizeOf(collection));
};

/**
 * Whether a call is a concurrent runner given the `collection` as its first argument that sets a concurrency that runs
 * every element of it at once: `Effect.all(effects, { concurrency: 2 })`.
 */
export const callRunsAtOnce = (references: References, call: ESTree.CallExpression, collection: ESTree.Node): boolean => {
  return isReferenceTo(references, call.callee, CONCURRENT_RUNNERS) && setsConcurrency(Array.drop(call.arguments, 1), sizeOf(collection));
};
