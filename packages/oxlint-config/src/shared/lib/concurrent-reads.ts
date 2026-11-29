import { Array, Function, Match, Option, pipe, Predicate } from 'effect';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

import type { StreamRead } from './handle-reads.ts';
import { memberName } from './member-name.ts';
import type { LiteralNode } from './node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from './references.ts';
import { staticKeyName } from './static-name.ts';

/**
 * The calls that run their effects at once when they are given a concurrency of two or more: `Effect.all` and
 * `Effect.forEach`, whose effects are their first argument.
 */
const CONCURRENT_RUNNERS = ['Effect.all', 'Effect.forEach'];

/**
 * The calls that read their streams together: `Stream.merge` and `Stream.drainFork`.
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
 * Whether the argument `child` is the effects of a call: its first argument.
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
const isMerger = (references: References, node: ESTree.Node): boolean => {
  return node.type === 'CallExpression' && isReferenceTo(references, node.callee, STREAM_MERGERS);
};

/**
 * Whether a climb from a read reaches a pipeline call through the stream the pipeline starts from: the source itself,
 * or, for `source.pipe(…)`, the member that reads `pipe` from it.
 */
const startsFrom = (call: ESTree.CallExpression, source: ESTree.Node, child: ESTree.Node): boolean => {
  return source === child || call.callee === child;
};

/**
 * Whether the pipeline a call is starts from `child` and has a merging step, so that the stream it starts from is read
 * together with the one its step takes (`handle.stdout.pipe(Stream.drainFork(handle.stderr), Stream.runDrain)`).
 */
const startsMergedPipeline = (references: References, call: ESTree.CallExpression, child: ESTree.Node): boolean => {
  return Option.exists(pipeline(references, call), ({ source, steps }) => {
    return (
      startsFrom(call, source, child) &&
      Array.some(steps, (step) => {
        return isMerger(references, step);
      })
    );
  });
};

/**
 * Whether a call reads the argument `child` together with its sibling streams: an `Effect.all` or `Effect.forEach`
 * with `child` as its effects and a concurrency of two or more, a `Stream.merge` or `Stream.drainFork`, or a pipeline
 * that starts from `child` and has such a merging step.
 */
const readsTogether = (references: References, call: ESTree.CallExpression, child: ESTree.Node): boolean => {
  if (isMerger(references, call) || startsMergedPipeline(references, call, child)) {
    return true;
  }

  if (!isReferenceTo(references, call.callee, CONCURRENT_RUNNERS)) {
    return false;
  }

  return isEffectsOf(call, child) && Array.some(Array.drop(call.arguments, 1), setsConcurrency);
};

/**
 * The call that stands for a group once it is found: the pipeline a merging step belongs to, so that the stream the
 * pipeline starts from and the one its step takes share one group, or the call itself.
 */
const groupOf = (references: References, call: ESTree.CallExpression): ESTree.Node => {
  const owner = pipe(
    Option.fromNullishOr(call.parent),
    Option.filter((parent): parent is ESTree.CallExpression => {
      return parent.type === 'CallExpression' && Array.contains(parent.arguments, call);
    }),
    Option.filter((parent) => {
      return isMerger(references, call) && Option.isSome(pipeline(references, parent));
    }),
  );

  return Option.getOrElse(owner, Function.constant(call));
};

/**
 * The call that reads an expression together with its sibling streams, among its ancestors; none when nothing reads it
 * concurrently.
 */
const concurrentGroup = (references: References, node: ESTree.Node): Option.Option<ESTree.Node> => {
  return Option.flatMap(Option.fromNullishOr(node.parent), (above) => {
    if (above.type === 'CallExpression' && readsTogether(references, above, node)) {
      return Option.some(groupOf(references, above));
    }

    return concurrentGroup(references, above);
  });
};

/**
 * A read of one stream with the call that reads it together with its siblings, when one does.
 */
interface GroupedRead {
  readonly group: Option.Option<ESTree.Node>;
  readonly name: string;
}

/**
 * Whether every piped stream is read in the call `group`.
 */
const readsAllIn = (grouped: readonly GroupedRead[], piped: readonly string[], group: ESTree.Node): boolean => {
  return Array.every(piped, (stream) => {
    return Array.some(grouped, (read) => {
      return (
        read.name === stream &&
        Option.exists(read.group, (found) => {
          return found === group;
        })
      );
    });
  });
};

/**
 * Whether the reads empty every piped stream: `handle.all` is read, the only piped stream is read, or each piped stream
 * is read inside the same call that runs its readers together (`Effect.all` or `Effect.forEach` with a concurrency of
 * two or more, `Stream.merge`, `Stream.drainFork`). Reads one after the other leave the second pipe to fill while the
 * first is waited on.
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

  const grouped = Array.map(reads, (read) => {
    return {
      group: concurrentGroup(references, read.node),
      name: read.name,
    };
  });

  return Array.some(grouped, ({ group }) => {
    return Option.exists(group, (candidate) => {
      return readsAllIn(grouped, piped, candidate);
    });
  });
};
