import { Array, Function, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isFunctionLike } from './local-definitions.ts';
import { isCall, pipeline } from './pipelines.ts';
import { isReferenceTo, type References } from './references.ts';

/**
 * The calls that stop reading a stream before its end, which leaves the pipe to fill: `Stream.take`, `Stream.takeUntil`,
 * `Stream.takeWhile` and their `Effect` and `Filter` variants, `Stream.runHead` and `Stream.runForEachWhile`.
 */
const TRUNCATORS = ['Stream.runForEachWhile', 'Stream.runHead', 'Stream.take', 'Stream.takeUntil', 'Stream.takeUntilEffect', 'Stream.takeWhile', 'Stream.takeWhileEffect', 'Stream.takeWhileFilter'];

/**
 * Where a climb from a read has got to: the node it has reached, and how the file's references resolve.
 */
interface Climb {
  readonly node: ESTree.Node;
  readonly references: References;
}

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
 * The steps of a pipeline that read the climbed node: all of them when the pipeline starts from it, the ones after it
 * when it is a step. None when the call is no pipeline or the node is neither.
 */
const stepsAfter = (call: ESTree.CallExpression, { node, references }: Climb): readonly ESTree.Argument[] => {
  return Option.match(pipeline(references, call), {
    onNone: Function.constant<readonly ESTree.Argument[]>([]),
    onSome: ({ source, steps }) => {
      if (source === node || call.callee === node) {
        return steps;
      }

      return Option.match(
        Array.findFirstIndex(steps, (step) => {
          return step === node;
        }),
        {
          onNone: Function.constant<readonly ESTree.Argument[]>([]),
          onSome: (index) => {
            return Array.drop(steps, index + 1);
          },
        },
      );
    },
  });
};

/**
 * Whether a call is a pipeline with a truncating step that reads the climbed node.
 */
const pipesThroughTruncator = (call: ESTree.CallExpression, climb: Climb): boolean => {
  return Array.some(stepsAfter(call, climb), (step) => {
    return isTruncator(climb.references, step);
  });
};

/**
 * Whether a call stops reading the climbed node before its end.
 */
const truncates = (call: ESTree.CallExpression, climb: Climb): boolean => {
  return appliesTruncator(call, climb) || pipesThroughTruncator(call, climb);
};

/**
 * Whether a read is cut short by any call above it, up to the function that holds it, however far above and whatever
 * joins it makes on the way: a merge read through `Stream.take`, as `Stream.merge(a, b).pipe(Stream.take(5))`, ends
 * before the pipes are empty. A read that is cut short leaves its pipe to fill, so no join of it counts.
 */
export const isTruncated = (climb: Climb): boolean => {
  return Option.exists(Option.fromNullishOr(climb.node.parent), (parent) => {
    if (isFunctionLike(parent)) {
      return false;
    }

    const cut = Option.exists(Option.liftPredicate(parent, isCall), (above) => {
      return truncates(above, climb);
    });

    return (
      cut ||
      isTruncated({
        node: parent,
        references: climb.references,
      })
    );
  });
};
