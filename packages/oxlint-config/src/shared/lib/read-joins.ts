import { Array, Function, Match, Option, pipe } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isFunctionLike } from './local-definitions.ts';
import { memberName } from './member-name.ts';
import { readsToBothEnds } from './merge-halting.ts';
import { isReferenceTo, type References } from './references.ts';
import { callRunsAtOnce, stepRunsAtOnce } from './runner-concurrency.ts';

/**
 * The calls that read two streams together: `Stream.merge`, `Stream.mergeResult` and `Stream.drainFork`, which read both
 * to their ends, and `Stream.mergeLeft` and `Stream.mergeRight`, which read one only until the other ends, as
 * `Stream.drainFork` does.
 */
const STREAM_MERGERS = ['Stream.drainFork', 'Stream.merge', 'Stream.mergeLeft', 'Stream.mergeResult', 'Stream.mergeRight'];

/**
 * The calls that stop reading a stream before its end, which leaves the pipe to fill: `Stream.take`, `Stream.takeUntil`,
 * `Stream.takeWhile` and `Stream.runHead`.
 */
const TRUNCATORS = ['Stream.runHead', 'Stream.take', 'Stream.takeUntil', 'Stream.takeWhile'];

/**
 * The function that starts a pipeline: `pipe(source, step, …)`.
 */
const PIPE = ['pipe'];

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
 * A pipeline: the stream it starts from and its steps.
 */
interface Pipeline {
  readonly source: ESTree.Node;
  readonly steps: readonly ESTree.Argument[];
}

/**
 * The steps of a pipeline call and the stream it starts from: `source.pipe(step, …)` or `pipe(source, step, …)`; none
 * for any other call.
 */
const pipeline = (references: References, call: ESTree.CallExpression): Option.Option<Pipeline> => {
  if (call.callee.type === 'MemberExpression' && Option.contains(memberName(call.callee), 'pipe')) {
    return Option.some({
      source: call.callee.object,
      steps: call.arguments,
    });
  }

  if (!isReferenceTo(references, call.callee, PIPE)) {
    return Option.none();
  }

  return Option.map(Array.head(call.arguments), (source) => {
    return {
      source,
      steps: Array.drop(call.arguments, 1),
    };
  });
};

/**
 * Whether a call merges streams: `Stream.merge(…)` or `Stream.drainFork(…)`.
 */
const isMerger = (references: References, node: ESTree.Node): node is ESTree.CallExpression => {
  return node.type === 'CallExpression' && isReferenceTo(references, node.callee, STREAM_MERGERS);
};

/**
 * Whether a merger call takes both streams: `Stream.merge(first, second, options?)`, not the data-last
 * `Stream.merge(second, options?)` that a pipeline step or a second call applies to the first.
 */
const takesBothStreams = (merger: ESTree.CallExpression): boolean => {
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
 * Whether a node is a data-last merge that reads both streams to their ends: `Stream.merge(second)` or
 * `Stream.drainFork(second)`, taking the first stream from the pipeline step or the call that applies it.
 */
const isLastMerge = (references: References, node: ESTree.Node): node is ESTree.CallExpression => {
  if (!isMerger(references, node)) {
    return false;
  }

  return !takesBothStreams(node) && readsToBothEnds(mergeOptions(node));
};

/**
 * Whether a node is written out as a collection of the reads it holds: an array or an object.
 */
const isCollection = (node: ESTree.Node): boolean => {
  return node.type === 'ArrayExpression' || node.type === 'ObjectExpression';
};

/**
 * Whether a node is a call.
 */
const isCall = (node: ESTree.Node): node is ESTree.CallExpression => {
  return node.type === 'CallExpression';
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
 * together by it.
 */
export interface Join {
  readonly group: ESTree.Node;
  readonly slot: ESTree.Node;
}

/**
 * The join of a group through a slot when the condition holds.
 */
const joinWhen = (holds: boolean, group: ESTree.Node, slot: ESTree.Node): Option.Option<Join> => {
  if (!holds) {
    return Option.none();
  }

  return Option.some({
    group,
    slot,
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
      return (
        above.callee === merge ||
        Option.exists(pipeline(references, above), ({ steps }) => {
          return Array.contains(steps, merge);
        })
      );
    }),
  );
};

/**
 * The join of a merger call with the climbed node as one of its streams: the call itself when it takes both streams,
 * the call that applies it to the first stream or the pipeline it is a step of when it takes the second only.
 */
const mergerJoin = (call: ESTree.CallExpression, { node, references }: Climb): Option.Option<Join> => {
  if (!isMerger(references, call) || !readsToBothEnds(mergeOptions(call))) {
    return Option.none();
  }

  if (takesBothStreams(call)) {
    return joinWhen(Array.contains(Array.take(call.arguments, 2), node), call, node);
  }

  return Option.flatMap(appliedBy(references, call), (group) => {
    return joinWhen(isEffectsOf(call, node), group, call);
  });
};

/**
 * The join of a data-last merge that a second call applies to the climbed node: `Stream.merge(second)(first)`.
 */
const appliedJoin = (call: ESTree.CallExpression, { node, references }: Climb): Option.Option<Join> => {
  return joinWhen(isLastMerge(references, call.callee) && Array.contains(call.arguments, node), call, node);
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

    const merged = Array.some(steps, (step) => {
      return isLastMerge(references, step);
    });

    const collected =
      isCollection(node) &&
      Array.some(steps, (step) => {
        return isCall(step) && stepRunsAtOnce(references, step, node);
      });

    return joinWhen(merged || collected, call, collected ? element : node);
  });
};

/**
 * The join of a concurrent runner given the climbed node as its collection of reads, at the element that holds the read.
 */
const runnerJoin = (call: ESTree.CallExpression, { element, node, references }: Climb): Option.Option<Join> => {
  if (!isEffectsOf(call, node) || !isCollection(node)) {
    return Option.none();
  }

  return joinWhen(callRunsAtOnce(references, call, node), call, element);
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
 * Whether a node stops reading the stream it is given: `Stream.runHead`, `Stream.take`, or the data-last `Stream.take(5)`.
 */
const isTruncator = (references: References, node: ESTree.Node): boolean => {
  if (isReferenceTo(references, node, TRUNCATORS)) {
    return true;
  }

  return isCall(node) && isReferenceTo(references, node.callee, TRUNCATORS);
};

/**
 * Whether a call applies a truncator to the climbed node: `Stream.take(stream, 5)`, `Stream.runHead(stream)` or the
 * applied `Stream.take(5)(stream)`.
 */
const appliesTruncator = (call: ESTree.CallExpression, { node, references }: Climb): boolean => {
  return Array.contains(call.arguments, node) && isTruncator(references, call.callee);
};

/**
 * Whether a call is a pipeline that starts from the climbed node and has a truncating step.
 */
const pipesThroughTruncator = (call: ESTree.CallExpression, { node, references }: Climb): boolean => {
  return Option.exists(pipeline(references, call), ({ source, steps }) => {
    if (source !== node && call.callee !== node) {
      return false;
    }

    return Array.some(steps, (step) => {
      return isTruncator(references, step);
    });
  });
};

/**
 * Whether a call stops reading the climbed node before its end. A read that is cut short leaves its pipe to fill, so no
 * join above it counts.
 */
const truncates = (call: ESTree.CallExpression, climb: Climb): boolean => {
  return appliesTruncator(call, climb) || pipesThroughTruncator(call, climb);
};

/**
 * Every join a read takes part in, from the innermost out, climbing the expression it is part of and stopping at the
 * function that holds it: a read in a callback is not read where the callback is written.
 */
export const joinsFrom = (climb: Climb): readonly Join[] => {
  return Option.match(Option.fromNullishOr(climb.node.parent), {
    onNone: Function.constant<readonly Join[]>([]),
    onSome: (parent) => {
      if (isFunctionLike(parent)) {
        return [];
      }

      const call = Option.liftPredicate(parent, isCall);

      if (
        Option.exists(call, (above) => {
          return truncates(above, climb);
        })
      ) {
        return [];
      }

      const here = Option.flatMap(call, (above) => {
        return joinAt(above, climb);
      });

      return [
        ...Option.toArray(here),
        ...joinsFrom({
          element: elementAt(parent, climb),
          node: parent,
          references: climb.references,
        }),
      ];
    },
  });
};
