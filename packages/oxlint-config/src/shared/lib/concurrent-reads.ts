import { Array, Function, Match, Option, Predicate, Result } from 'effect';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

import type { StreamRead } from './handle-reads.ts';
import { isFunctionLike } from './local-definitions.ts';
import { memberName } from './member-name.ts';
import type { LiteralNode } from './node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from './references.ts';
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
 * Whether the options of a merge keep reading both streams to their ends: no `haltStrategy`, or `'both'`. `'left'`,
 * `'right'` and `'either'` stop reading one stream when the other ends, which leaves its pipe to fill. Options the tree
 * does not show are taken as `'both'`.
 */
const readsToBothEnds = (options: Option.Option<ESTree.Argument>): boolean => {
  return Option.match(options, {
    onNone: Function.constTrue,
    onSome: (argument) => {
      if (argument.type !== 'ObjectExpression') {
        return true;
      }

      return Option.match(
        Array.findFirst(argument.properties, (member) => {
          return member.type === 'Property' && Option.contains(staticKeyName(member), 'haltStrategy');
        }),
        {
          onNone: Function.constTrue,
          onSome: (member) => {
            return member.type === 'Property' && member.value.type === 'Literal' && member.value.value === 'both';
          },
        },
      );
    },
  });
};

/**
 * Whether a node is a data-last merge that reads both streams to their ends: `Stream.merge(second)` or
 * `Stream.drainFork(second)`, taking the first stream from the pipeline step or the call that applies it.
 */
const isLastMerge = (references: References, node: ESTree.Node): node is ESTree.CallExpression => {
  return isMerger(references, node) && !takesBothStreams(node) && readsToBothEnds(mergeOptions(node));
};

/**
 * Whether a node is written out as a collection of the reads it holds: an array or an object.
 */
const isCollection = (node: ESTree.Node): boolean => {
  return node.type === 'ArrayExpression' || node.type === 'ObjectExpression';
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
 * A place where reads are read together: the call that reads them at once, and the operand the read comes through, so
 * that two reads that come through the same operand (`Stream.concat(a, b)` merged with a third stream) are not read
 * together by it.
 */
interface Join {
  readonly group: ESTree.Node;
  readonly slot: ESTree.Node;
}

/**
 * The join of a merger call with `node` as one of its streams: the call itself when it takes both streams, the call
 * that applies it to the first stream or the pipeline it is a step of when it takes the second only.
 */
const mergerJoin = (references: References, call: ESTree.CallExpression, node: ESTree.Node): Option.Option<Join> => {
  if (!isMerger(references, call) || !readsToBothEnds(mergeOptions(call))) {
    return Option.none();
  }

  if (takesBothStreams(call)) {
    return Option.liftPredicate({ group: call, slot: node }, () => {
      return Array.contains(Array.take(call.arguments, 2), node);
    });
  }

  const above = call.parent;

  if (above?.type !== 'CallExpression' || !isEffectsOf(call, node)) {
    return Option.none();
  }

  const appliedByCall = above.callee === call;

  const stepOfPipeline = Option.exists(pipeline(references, above), ({ steps }) => {
    return Array.contains(steps, call);
  });

  return Option.liftPredicate({ group: above, slot: call }, () => {
    return appliedByCall || stepOfPipeline;
  });
};

/**
 * The join of a data-last merge that a second call applies to `node`: `Stream.merge(second)(first)`.
 */
const appliedJoin = (references: References, call: ESTree.CallExpression, node: ESTree.Node): Option.Option<Join> => {
  return Option.liftPredicate({ group: call, slot: node }, () => {
    return isLastMerge(references, call.callee) && Array.contains(call.arguments, node);
  });
};

/**
 * The join of a pipeline that starts from `node`: its merging step reads the stream it starts from together with the
 * step's own, and a concurrent runner step reads the collection it starts from at once.
 */
const sourceJoin = (references: References, call: ESTree.CallExpression, node: ESTree.Node, element: ESTree.Node): Option.Option<Join> => {
  return Option.flatMap(pipeline(references, call), ({ source, steps }) => {
    const merged = Array.some(steps, (step) => {
      return isLastMerge(references, step);
    });

    const collected =
      isCollection(node) &&
      Array.some(steps, (step) => {
        return step.type === 'CallExpression' && runsAtOnce(references, step, 0);
      });

    return Option.liftPredicate({ group: call, slot: collected ? element : node }, () => {
      return (source === node || call.callee === node) && (merged || collected);
    });
  });
};

/**
 * The join of a concurrent runner given `node` as its collection of reads, at the element that holds the read.
 */
const runnerJoin = (references: References, call: ESTree.CallExpression, node: ESTree.Node, element: ESTree.Node): Option.Option<Join> => {
  return Option.liftPredicate({ group: call, slot: element }, () => {
    return isEffectsOf(call, node) && isCollection(node) && runsAtOnce(references, call, 1);
  });
};

/**
 * The join a call makes of `node`, one of its arguments or the stream a pipeline call starts from: a merger takes it as
 * one of its streams, a pipeline merges or runs it at once, a concurrent runner runs the collection it is in; none when
 * the call reads it on its own, such as `collect(handle.stdout)`.
 */
const joinAt = (references: References, call: ESTree.CallExpression, node: ESTree.Node, element: ESTree.Node): Option.Option<Join> => {
  return Option.firstSomeOf([mergerJoin(references, call, node), appliedJoin(references, call, node), sourceJoin(references, call, node, element), runnerJoin(references, call, node, element)]);
};

/**
 * The element of a collection a climb has come up through: the array element or object member that holds the read, which
 * is what a concurrent runner reads at once; otherwise the node the climb has reached.
 */
const elementAt = (parent: ESTree.Node, node: ESTree.Node, element: ESTree.Node): ESTree.Node => {
  return Match.value(parent).pipe(
    Match.discriminator('type')('ArrayExpression', () => {
      return node;
    }),
    Match.discriminator('type')('ObjectExpression', () => {
      return element;
    }),
    Match.orElse(() => {
      return parent;
    }),
  );
};

/**
 * Every join a read takes part in, from the innermost out, climbing the expression it is part of and stopping at the
 * function that holds it: a read in a callback is not read where the callback is written.
 */
const joinsFrom = (references: References, node: ESTree.Node, element: ESTree.Node): readonly Join[] => {
  return Option.match(Option.fromNullishOr(node.parent), {
    onNone: Function.constant<readonly Join[]>([]),
    onSome: (parent) => {
      if (isFunctionLike(parent)) {
        return [];
      }

      const here = parent.type === 'CallExpression' ? joinAt(references, parent, node, element) : Option.none<Join>();

      return [...Option.toArray(here), ...joinsFrom(references, parent, elementAt(parent, node, element))];
    },
  });
};

/**
 * A read of one stream with every join it takes part in.
 */
interface JoinedRead {
  readonly joins: readonly Join[];
  readonly name: string;
}

/**
 * Whether every piped stream is read in the call `group`, each through an operand of its own: streams read through one
 * operand (`Stream.concat(stdout, stderr)` merged with a third stream) are read one after the other, not together.
 */
const readsAllIn = (joined: readonly JoinedRead[], piped: readonly string[], group: ESTree.Node): boolean => {
  const slots = Array.map(piped, (stream) => {
    return Array.flatMap(joined, (read) => {
      return Array.filterMap(read.name === stream ? read.joins : [], (join) => {
        return join.group === group ? Result.succeed(join.slot) : Result.failVoid;
      });
    });
  });

  return Array.every(slots, Array.isReadonlyArrayNonEmpty) && Array.length(Array.dedupe(Array.flatten(slots))) >= Array.length(piped);
};

/**
 * Whether the reads empty every piped stream: `handle.all` is read, the only piped stream is read, or each piped stream
 * is read through an operand of its own of one call that reads them together: `Effect.all`, `Effect.forEach` or
 * `Stream.mergeAll` with a concurrency of two or more, `Stream.merge` (that does not halt early), `Stream.drainFork`.
 * Reads one after the other, or through one sequential operand (`Stream.concat(stdout, stderr)`), leave the second pipe
 * to fill while the first is waited on. `Stream.drainFork` reads its background stream only until the foreground ends,
 * so it empties the second pipe of a child whose output ends with the first.
 */
export const drainsPipes = (sourceCode: SourceCode, reads: readonly StreamRead[], piped: readonly string[]): boolean => {
  const names = Array.map(reads, (read) => {
    return read.name;
  });

  const readsTheOnlyPipe = Array.every(piped, (stream) => {
    return Array.contains(names, stream);
  });

  if (Array.contains(names, 'all') || (readsTheOnlyPipe && Array.isReadonlyArrayEmpty(Array.drop(piped, 1)))) {
    return true;
  }

  const references = packageAndGlobalReferences(sourceCode, 'effect');

  const joined = Array.map(reads, (read) => {
    return {
      joins: joinsFrom(references, read.node, read.node),
      name: read.name,
    };
  });

  return Array.some(
    Array.flatMap(joined, ({ joins }) => {
      return joins;
    }),
    ({ group }) => {
      return readsAllIn(joined, piped, group);
    },
  );
};
