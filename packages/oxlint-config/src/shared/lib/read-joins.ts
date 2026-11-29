import { Array, Function, Match, Option, pipe } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isFunctionLike } from './local-definitions.ts';
import type { Halt } from './merge-halting.ts';
import { isCall, pipeline } from './pipelines.ts';
import { isTruncated } from './read-truncation.ts';
import type { References } from './references.ts';
import { callRunsAtOnce, stepRunsAtOnce } from './runner-concurrency.ts';
import { haltOf, isMerger, lastMergeHalt, takesBothStreams } from './stream-mergers.ts';

/**
 * Whether the argument `child` is the first argument of a call: the effects or streams it collects, or the stream a
 * data-last merge takes.
 */
const isEffectsOf = (call: ESTree.CallExpression, child: ESTree.Node): boolean => {
  return Option.exists(Array.head(call.arguments), (first) => {
    return first === child;
  });
};

/**
 * Whether a node is written out as a collection of the reads it holds: an array or an object.
 */
const isCollection = (node: ESTree.Node): boolean => {
  return node.type === 'ArrayExpression' || node.type === 'ObjectExpression';
};

/**
 * Where a climb from a read has got to: the node it has reached, the array element or object member the read is in, and
 * how the file's references resolve.
 */
interface Climb {
  readonly element: ESTree.Node;
  readonly node: ESTree.Node;
  readonly references: References;
}

/**
 * A place where reads are read together: the call that reads them at once, and the operand the read comes through, so
 * that two reads that come through the same operand (`Stream.concat(a, b)` merged with a third stream) are not read
 * together by it. `governs` says that the group stops reading when this operand ends (the left operand of
 * `Stream.drainFork` or `Stream.mergeLeft`, the right one of `Stream.mergeRight`), so that a read that governs a group
 * must be the one whose end the child's output ends with. `bounded` says that the operand is read only until the other
 * one ends, so whatever is read through the group is cut short by it, as `other` ends `Stream.mergeLeft(other, group)`.
 */
export interface Join {
  readonly bounded: boolean;
  readonly governs: boolean;
  readonly group: ESTree.Node;
  readonly slot: ESTree.Node;
}

/**
 * The join when the condition holds.
 */
const joinWhen = (holds: boolean, join: Join): Option.Option<Join> => {
  return Option.liftPredicate(join, Function.constant(holds));
};

/**
 * Whether a call applies a data-last merge: the call that applies it to the first stream (`Stream.merge(second)(first)`)
 * or a pipeline that has it as a step.
 */
const appliesMerge = (references: References, call: ESTree.CallExpression, merge: ESTree.CallExpression): boolean => {
  if (call.callee === merge) {
    return true;
  }

  return Option.exists(pipeline(references, call), ({ steps }) => {
    return Array.contains(steps, merge);
  });
};

/**
 * The call that a data-last merge is applied by: the call that applies it to the first stream
 * (`Stream.merge(second)(first)`) or the pipeline it is a step of.
 */
const appliedBy = (references: References, merge: ESTree.CallExpression): Option.Option<ESTree.CallExpression> => {
  return pipe(
    Option.fromNullishOr(merge.parent),
    Option.filter(isCall),
    Option.filter((above) => {
      return appliesMerge(references, above, merge);
    }),
  );
};

/**
 * The side a position among the two streams of a merger takes: the first stream is on the left, the second on the right.
 */
const sideAt = (index: number): Halt => {
  if (index === 0) {
    return 'left';
  }

  return 'right';
};

/**
 * Whether an operand on a side of a merge is read only until the other ends: the merge halts on a side, and it is not this one.
 */
const isBounded = (halt: Halt, side: Halt): boolean => {
  return halt !== 'both' && halt !== side;
};

/**
 * The join of a merger call that takes both streams, with the climbed node as the one of them it is.
 */
const operandJoin = (call: ESTree.CallExpression, halt: Halt, node: ESTree.Node): Option.Option<Join> => {
  return pipe(
    Array.take(call.arguments, 2),
    Array.findFirstIndex((argument) => {
      return argument === node;
    }),
    Option.map((index) => {
      return {
        bounded: isBounded(halt, sideAt(index)),
        governs: halt === sideAt(index),
        group: call,
        slot: node,
      };
    }),
  );
};

/**
 * The join of a merger call with the climbed node as one of its streams: the call itself when it takes both streams,
 * the call that applies it to the first stream or the pipeline it is a step of when it takes the second only.
 */
const mergerJoin = (call: ESTree.CallExpression, { node, references }: Climb): Option.Option<Join> => {
  if (!isMerger(references, call)) {
    return Option.none();
  }

  return Option.flatMap(haltOf(references, call), (halt) => {
    if (takesBothStreams(call)) {
      return operandJoin(call, halt, node);
    }

    return Option.flatMap(appliedBy(references, call), (group) => {
      return joinWhen(isEffectsOf(call, node), {
        bounded: isBounded(halt, 'right'),
        governs: halt === 'right',
        group,
        slot: call,
      });
    });
  });
};

/**
 * The join of a data-last merge that a second call applies to the climbed node: `Stream.merge(second)(first)`.
 */
const appliedJoin = (call: ESTree.CallExpression, { node, references }: Climb): Option.Option<Join> => {
  return Option.flatMap(lastMergeHalt(references, call.callee), (halt) => {
    return joinWhen(Array.contains(call.arguments, node), {
      bounded: isBounded(halt, 'left'),
      governs: halt === 'left',
      group: call,
      slot: node,
    });
  });
};

/**
 * Whether a pipeline step runs the collection the pipeline starts from at once.
 */
const runsCollected = (references: References, steps: readonly ESTree.Argument[], collection: ESTree.Node): boolean => {
  if (!isCollection(collection)) {
    return false;
  }

  return Array.some(steps, (step) => {
    return isCall(step) && stepRunsAtOnce(references, step, collection);
  });
};

/**
 * The join of a pipeline that starts from the climbed node: its merging step reads the stream it starts from together
 * with the step's own, and a concurrent runner step reads the collection it starts from at once.
 */
const sourceJoin = (call: ESTree.CallExpression, { element, node, references }: Climb): Option.Option<Join> => {
  return Option.flatMap(pipeline(references, call), ({ source, steps }) => {
    if (source !== node && call.callee !== node) {
      return Option.none();
    }

    if (runsCollected(references, steps, node)) {
      return Option.some({
        bounded: false,
        governs: false,
        group: call,
        slot: element,
      });
    }

    return Option.map(
      Array.findFirst(steps, (step) => {
        return lastMergeHalt(references, step);
      }),
      (halt) => {
        return {
          bounded: isBounded(halt, 'left'),
          governs: halt === 'left',
          group: call,
          slot: node,
        };
      },
    );
  });
};

/**
 * The join of a concurrent runner given the climbed node as its collection of reads, at the element that holds the read.
 */
const runnerJoin = (call: ESTree.CallExpression, { element, node, references }: Climb): Option.Option<Join> => {
  if (!isEffectsOf(call, node) || !isCollection(node)) {
    return Option.none();
  }

  return joinWhen(callRunsAtOnce(references, call, node), {
    bounded: false,
    governs: false,
    group: call,
    slot: element,
  });
};

/**
 * The join a call makes of the climbed node, one of its arguments or the stream a pipeline call starts from: a merger
 * takes it as one of its streams, a pipeline merges or runs it at once, a concurrent runner runs the collection it is in;
 * none when the call reads it on its own, such as `collect(handle.stdout)`.
 */
const joinAt = (call: ESTree.CallExpression, climb: Climb): Option.Option<Join> => {
  return Option.firstSomeOf([mergerJoin(call, climb), appliedJoin(call, climb), sourceJoin(call, climb), runnerJoin(call, climb)]);
};

/**
 * The element of a collection a climb has come up through: the array element or object member that holds the read, which
 * is what a concurrent runner reads at once; otherwise the node the climb has reached.
 */
const elementAt = (parent: ESTree.Node, { element, node }: Climb): ESTree.Node => {
  return Match.value(parent).pipe(Match.discriminator('type')('ArrayExpression', Function.constant(node)), Match.discriminator('type')('ObjectExpression', Function.constant(element)), Match.orElse(Function.constant(parent)));
};

/**
 * Every join a read takes part in, from the innermost out, climbing the expression it is part of and stopping at the
 * function that holds it: a read in a callback is not read where the callback is written.
 */
const joinsAbove = (climb: Climb): readonly Join[] => {
  return Option.match(Option.fromNullishOr(climb.node.parent), {
    onNone: Function.constant<readonly Join[]>([]),
    onSome: (parent) => {
      if (isFunctionLike(parent)) {
        return [];
      }

      const here = Option.flatMap(Option.liftPredicate(parent, isCall), (call) => {
        return joinAt(call, climb);
      });

      return [
        ...Option.toArray(here),
        ...joinsAbove({
          element: elementAt(parent, climb),
          node: parent,
          references: climb.references,
        }),
      ];
    },
  });
};

/**
 * Every join a read takes part in, from the innermost out; none for a read that is cut short.
 */
export const joinsFrom = (climb: Climb): readonly Join[] => {
  if (isTruncated(climb)) {
    return [];
  }

  return joinsAbove(climb);
};
