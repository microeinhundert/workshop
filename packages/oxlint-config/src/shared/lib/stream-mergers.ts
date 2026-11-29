import { Array, Match, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { type Halt, mergeHalt } from './merge-halting.ts';
import { isReferenceTo, referencePath, type References } from './references.ts';

/**
 * The calls that read two streams together: `Stream.merge` and `Stream.mergeResult` (that always reads both to their
 * ends), and `Stream.drainFork`, `Stream.mergeLeft` and `Stream.mergeRight`, which read until one operand ends.
 */
const STREAM_MERGERS = ['Stream.drainFork', 'Stream.merge', 'Stream.mergeLeft', 'Stream.mergeResult', 'Stream.mergeRight'];

/**
 * The halt a merger has by its name: `drainFork(a, b)` and `mergeLeft(a, b)` read `b` until `a` ends, `mergeRight(a, b)`
 * reads `a` until `b` ends, and `mergeResult` reads both to their ends. `Stream.merge` takes its halt from its options.
 */
const namedHalt = (path: string): Option.Option<Halt> => {
  return Match.value(path).pipe(
    Match.whenOr('Stream.drainFork', 'Stream.mergeLeft', () => {
      return Option.some<Halt>('left');
    }),
    Match.when('Stream.mergeRight', () => {
      return Option.some<Halt>('right');
    }),
    Match.when('Stream.mergeResult', () => {
      return Option.some<Halt>('both');
    }),
    Match.orElse(Option.none<Halt>),
  );
};

/**
 * Whether a call merges streams: one of the calls of `STREAM_MERGERS`.
 */
export const isMerger = (references: References, node: ESTree.Node): node is ESTree.CallExpression => {
  return node.type === 'CallExpression' && isReferenceTo(references, node.callee, STREAM_MERGERS);
};

/**
 * Whether a merger call takes both streams: `Stream.merge(first, second, options?)`, not the data-last
 * `Stream.merge(second, options?)` that a pipeline step or a second call applies to the first.
 */
export const takesBothStreams = (merger: ESTree.CallExpression): boolean => {
  return Option.exists(Array.get(merger.arguments, 1), (second) => {
    return second.type !== 'ObjectExpression';
  });
};

/**
 * The options argument of a merger call: the third argument of the data-first form, the second of the data-last one.
 */
const mergeOptions = (merger: ESTree.CallExpression): Option.Option<ESTree.Argument> => {
  return Array.get(merger.arguments, takesBothStreams(merger) ? 2 : 1);
};

/**
 * The halt of a merger call: which operand governs how long it reads. None for options the tree does not show and for
 * `'either'`.
 */
export const haltOf = (references: References, merger: ESTree.CallExpression): Option.Option<Halt> => {
  const named = Option.flatMap(referencePath(references, merger.callee), (path) => {
    return namedHalt(path);
  });

  return Option.orElse(named, () => {
    return mergeHalt(mergeOptions(merger));
  });
};

/**
 * The halt of a node that is a data-last merge: `Stream.merge(second)` or `Stream.drainFork(second)`, taking the first
 * stream from the pipeline step or the call that applies it. None for any other node.
 */
export const lastMergeHalt = (references: References, node: ESTree.Node): Option.Option<Halt> => {
  if (!isMerger(references, node) || takesBothStreams(node)) {
    return Option.none();
  }

  return haltOf(references, node);
};
