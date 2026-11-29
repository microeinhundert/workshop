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
 * Whether the call `group` stops reading when a `stderr` operand ends (`Stream.drainFork(stderr, stdout)`): the pipe of
 * `stdout` is then read only until `stderr` ends, which a child that writes `stdout` after that never gets past.
 */
const endsWithStderr = (joined: readonly JoinedRead[], group: ESTree.Node): boolean => {
  return pipe(
    joined,
    Array.filter((read) => {
      return read.name === 'stderr';
    }),
    Array.flatMap((read) => {
      return read.joins;
    }),
    Array.some((join) => {
      return join.group === group && join.governs;
    }),
  );
};

/**
 * Whether a read of the call `group` is cut short by a merge above it that reads the group only until another stream ends:
 * `Stream.mergeLeft(other, Stream.merge(stdout, stderr))` stops reading both when `other` ends.
 */
const isBoundedAbove = (joined: readonly JoinedRead[], group: ESTree.Node): boolean => {
  return pipe(
    joined,
    Array.flatMap((read) => {
      return Array.drop(
        Array.dropWhile(read.joins, (join) => {
          return join.group !== group;
        }),
        1,
      );
    }),
    Array.some((join) => {
      return join.bounded;
    }),
  );
};

/**
 * Whether every piped stream is read in the call `group`, each through an operand of its own, and the group does not stop
 * reading when `stderr` ends: streams read through one operand (`Stream.concat(stdout, stderr)` merged with a third
 * stream) are read one after the other, not together.
 */
const readsAllIn = (joined: readonly JoinedRead[], piped: readonly string[], group: ESTree.Node): boolean => {
  const slots = Array.map(piped, (stream) => {
    return slotsOf(joined, stream, group);
  });

  const operands = pipe(slots, Array.flatten, Array.dedupe);

  if (endsWithStderr(joined, group) || isBoundedAbove(joined, group)) {
    return false;
  }

  return Array.every(slots, Array.isReadonlyArrayNonEmpty) && Array.length(operands) >= Array.length(piped);
};

/**
 * Whether the reads are shown to empty every piped stream: `handle.all` is read, the only piped stream is read, or each
 * piped stream is read through an operand of its own of one call that reads them together: `Effect.all`,
 * `Effect.forEach` or `Stream.mergeAll` over a collection written out, with a concurrency of `'unbounded'` or at least
 * its element count (a smaller one starts the later reads only when an earlier one ends), `Stream.merge` that halts on
 * both ends and `Stream.mergeResult` (which always reads both to their ends), or a merge that reads one operand only until
 * the other ends: `Stream.drainFork(stdout, stderr)`, `Stream.mergeLeft(stdout, stderr)`,
 * `Stream.mergeRight(stderr, stdout)` and `Stream.merge` with `haltStrategy` `'left'` or `'right'` naming `stdout`, as long as no one-sided merge above the group reads it only until another stream ends. The
 * operand that governs must be `stdout`, since the spawner reads piped `stderr` only until `stdout` ends; a merge that
 * `stderr` governs, or `'either'`, leaves a pipe to fill. Reads one after the other, through one sequential operand
 * (`Stream.concat(stdout, stderr)`), or cut short by `Stream.take`, `takeUntil`, `takeWhile` or `Stream.runHead` anywhere
 * above them leave the second pipe to fill while the first is waited on. Reads the tree does not show to run together
 * (forks, effects bound to a const, thunk elements) are not counted.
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
