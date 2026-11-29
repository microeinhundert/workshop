import { Array, Function, Match, Option, pipe, Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isFunctionLike } from './local-definitions.ts';
import { memberName } from './member-name.ts';
import type { LiteralNode } from './node-types.ts';
import { isReferenceTo, type References } from './references.ts';
import { staticKeyName } from './static-name.ts';

/**
 * The calls that run what their first argument collects at once when they are given a concurrency of two or more:
 * `Effect.all` and `Effect.forEach` over effects or streams, `Stream.mergeAll` over streams.
 */
const CONCURRENT_RUNNERS = ['Effect.all', 'Effect.forEach', 'Stream.mergeAll'];

/**
 * The calls that read two streams together: `Stream.merge` and `Stream.drainFork`.
 */
const STREAM_MERGERS = ['Stream.drainFork', 'Stream.merge'];

/**
 * The function that starts a pipeline: `pipe(source, step, …)`.
 */
const PIPE = ['pipe'];

/**
 * Whether a literal is a concurrency of two or more, or `'unbounded'`.
 */
const isManyAtOnce = (literal: LiteralNode['value']): boolean => {
  return Match.value(literal).pipe(
    Match.when('unbounded', Function.constTrue),
    Match.when(Predicate.isNumber, (count) => {
      return count >= 2;
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a node is a literal that is a concurrency of two or more, or `'unbounded'`.
 */
const isManyAtOnceNode = (node: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('Literal', ({ value }) => {
      return isManyAtOnce(value);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether an object member is the option `concurrency` with a concurrency of two or more.
 */
const isConcurrencyOption = (member: ESTree.ObjectExpression['properties'][number]): boolean => {
  return Match.value(member).pipe(
    Match.discriminator('type')('Property', (property) => {
      return Option.contains(staticKeyName(property), 'concurrency') && isManyAtOnceNode(property.value);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether an argument is an object of options that sets a concurrency of two or more.
 */
const setsConcurrency = (argument: ESTree.Node): boolean => {
  return argument.type === 'ObjectExpression' && Array.some(argument.properties, isConcurrencyOption);
};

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
 * Whether a node is the literal `'both'`.
 */
const isBoth = (node: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('Literal', ({ value }) => {
      return value === 'both';
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The value of the option `haltStrategy` an object member sets; none for any other member.
 */
const haltStrategyOf = (member: ESTree.ObjectExpression['properties'][number]): Option.Option<ESTree.Node> => {
  return Match.value(member).pipe(
    Match.discriminator('type')('Property', (property) => {
      return Option.liftPredicate(property.value, () => {
        return Option.contains(staticKeyName(property), 'haltStrategy');
      });
    }),
    Match.orElse(Option.none<ESTree.Node>),
  );
};

/**
 * Whether the options of a merge keep reading both streams to their ends: no `haltStrategy`, or `'both'`. `'left'`,
 * `'right'` and `'either'` stop reading one stream when the other ends, which leaves its pipe to fill. Options the tree
 * does not show are taken as `'both'`.
 */
const readsToBothEnds = (options: Option.Option<ESTree.Argument>): boolean => {
  return Option.match(options, {
    onNone: Function.constTrue,
    onSome: (argument) => {
      return Match.value(argument).pipe(
        Match.discriminator('type')('ObjectExpression', ({ properties }) => {
          return Array.every(
            Array.flatMap(properties, (member) => {
              return Option.toArray(haltStrategyOf(member));
            }),
            isBoth,
          );
        }),
        Match.orElse(Function.constTrue),
      );
    },
  });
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
 * Whether a call is a concurrent runner that sets a concurrency of two or more among the arguments after the
 * `collected` ones: one for a call given its collection (`Effect.all(effects, options)`), none for a pipeline step,
 * which takes the collection from its pipeline (`Effect.forEach(collect, options)`).
 */
const runsAtOnce = (references: References, call: ESTree.CallExpression, collected: number): boolean => {
  return isReferenceTo(references, call.callee, CONCURRENT_RUNNERS) && Array.some(Array.drop(call.arguments, collected), setsConcurrency);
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
        return isCall(step) && runsAtOnce(references, step, 0);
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

  return joinWhen(runsAtOnce(references, call, 1), call, element);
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
export const joinsFrom = (climb: Climb): readonly Join[] => {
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
        ...joinsFrom({
          element: elementAt(parent, climb),
          node: parent,
          references: climb.references,
        }),
      ];
    },
  });
};
