import { Array, pipe, Result } from 'effect';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

import type { StreamRead } from './handle-reads.ts';
import { type Join, joinsFrom } from './read-joins.ts';
import { packageAndGlobalReferences } from './references.ts';

/**
 * A read of one stream with every join it takes part in.
 */
interface JoinedRead {
  readonly joins: readonly Join[];
  readonly name: string;
}

/**
 * The operands of the call `group` that a stream is read through.
 */
const slotsOf = (joined: readonly JoinedRead[], stream: string, group: ESTree.Node): readonly ESTree.Node[] => {
  return pipe(
    joined,
    Array.filter((read) => {
      return read.name === stream;
    }),
    Array.flatMap((read) => {
      return Array.filterMap(read.joins, (join) => {
        if (join.group !== group) {
          return Result.failVoid;
        }

        return Result.succeed(join.slot);
      });
    }),
  );
};

/**
 * Whether every piped stream is read in the call `group`, each through an operand of its own: streams read through one
 * operand (`Stream.concat(stdout, stderr)` merged with a third stream) are read one after the other, not together.
 */
const readsAllIn = (joined: readonly JoinedRead[], piped: readonly string[], group: ESTree.Node): boolean => {
  const slots = Array.map(piped, (stream) => {
    return slotsOf(joined, stream, group);
  });

  const operands = pipe(slots, Array.flatten, Array.dedupe);

  return Array.every(slots, Array.isReadonlyArrayNonEmpty) && Array.length(operands) >= Array.length(piped);
};

/**
 * Whether the reads are shown to empty every piped stream: `handle.all` is read, the only piped stream is read, or each
 * piped stream is read through an operand of its own of one call that reads them together: `Effect.all`,
 * `Effect.forEach` or `Stream.mergeAll` over a collection written out, with a concurrency of `'unbounded'` or at least
 * its element count (a smaller one starts the later reads only when an earlier one ends), `Stream.merge` and
 * `Stream.mergeResult` (that do not halt early), `Stream.drainFork`, `Stream.mergeLeft`, `Stream.mergeRight`. Reads one
 * after the other, through one sequential operand (`Stream.concat(stdout, stderr)`), or cut short (`Stream.take`,
 * `Stream.runHead`) leave the second pipe to fill while the first is waited on. `Stream.drainFork` reads its background
 * stream only until the foreground ends, so it empties the second pipe of a child whose output ends with the first.
 * Reads the tree does not show to run together (forks, effects bound to a const, thunk elements) are not counted.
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
      joins: joinsFrom({
        element: read.node,
        node: read.node,
        references,
      }),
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
