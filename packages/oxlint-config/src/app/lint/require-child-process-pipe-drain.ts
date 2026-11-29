import { Array, Option } from 'effect';
import { defineRule, type ESTree, type SourceCode } from 'vite-plus/lint/plugins';

import { drainsPipes } from '../../shared/lib/concurrent-reads.ts';
import { handleReads } from '../../shared/lib/handle-reads.ts';
import { pipedStreams } from '../../shared/lib/spawn-commands.ts';
import { spawnedHandle } from '../../shared/lib/spawn-handles.ts';

/**
 * Whether a declaration binds a process handle whose piped output is left to fill: its command is seen, it pipes
 * `stdout` or `stderr`, the handle's reads are seen, and they do not empty every piped stream concurrently.
 */
const leavesPipeFull = (sourceCode: SourceCode, declarator: ESTree.VariableDeclarator): boolean => {
  const piped = Option.flatMap(spawnedHandle(declarator), (spawn) => {
    return Option.flatMap(Array.head(spawn.arguments), (command) => {
      return pipedStreams(sourceCode, command);
    });
  });

  return Option.exists(Option.all([piped, handleReads(sourceCode, declarator)]), ([streams, reads]) => {
    return Array.isReadonlyArrayNonEmpty(streams) && !drainsPipes(sourceCode, reads, streams);
  });
};

/**
 * Requires a spawned process to have every piped output read concurrently: `stdout` and `stderr` both, each through an
 * operand of its own of one `Effect.all`, `Effect.forEach` or `Stream.mergeAll` over a collection written out, with a
 * concurrency of `'unbounded'` or at least its element count (also data-last, as
 * `pipe([handle.stdout, handle.stderr], Effect.forEach(collect, { concurrency: 2 }))`; a smaller concurrency starts the
 * later reads only when an earlier one ends), of a `Stream.merge` that halts on both ends (no `haltStrategy`, or
 * `'both'`) or a `Stream.mergeResult` (which always reads both to their ends), or of a merge that reads one operand only
 * until the other ends, in a call or a pipeline step (`handle.stdout.pipe(Stream.drainFork(handle.stderr),
 * Stream.runDrain)`), or `all` (both interleaved), unless its command sets a stream to `'ignore'` or `'inherit'` (also
 * as `{ stream: 'ignore' }`). Streams that come through one operand (`Stream.concat(handle.stdout, handle.stderr)`
 * merged with a third stream, or both inside one `Effect.andThen`) are read one after the other and do not count, nor
 * does a read cut short by `Stream.take`, `Stream.takeUntil`, `Stream.takeWhile` or `Stream.runHead`, however far above
 * the read (`Stream.merge(a, b).pipe(Stream.take(5))`).
 *
 * One operand of a one-sided merge governs it, and only `stdout` may: the spawner reads piped `stderr` and discards it
 * until `stdout` ends (`ChildProcessSpawner.ts`), so the merges the rule accepts read `stderr` until `stdout` ends:
 * `Stream.drainFork(stdout, stderr)` and `Stream.mergeLeft(stdout, stderr)` (the left operand governs),
 * `Stream.mergeRight(stderr, stdout)` (the right one), `Stream.merge` with `haltStrategy: 'left'` for
 * `(stdout, stderr)` or `'right'` for `(stderr, stdout)`. The mirrored forms (`Stream.drainFork(stderr, stdout)`) stop
 * reading `stdout` when `stderr` ends, and `'either'` stops at whichever ends first, so they are reported.
 *
 * Only what the syntax tree shows counts: the rule cannot see forks (`Effect.fork`), effects bound to a const or thunk
 * elements, so a handle read that way is reported as not shown to read concurrently. Options it cannot see (a variable
 * or spread as the options of a merge, a `haltStrategy` or `concurrency` that is no literal) are not shown to read
 * both streams to their ends either, and are reported. A concurrency below the number of elements starts the later
 * reads only when an earlier one ends, and the rule does not rely on the order they start in, so it is reported too.
 *
 * A child's pipe is emptied only by a reader, so a child that writes more than the pipe holds blocks and its run never
 * ends, and reading one pipe to its end before the other leaves the second full; reading only the exit code leaves
 * both full. The rule reads a handle bound by `const handle = yield* spawner.spawn(command)` or destructured from it
 * (also at the start of a pipeline or inside a handle-preserving wrapper such as `Effect.catch` or `Effect.mapError`) in
 * the function that declares it, for a command written in place as `ChildProcess.make(…)`, tagging a template or bound
 * to a `const`, with options written out. A command or options it cannot see, a handle that is passed to a call or
 * returned are not reported. A destructured stream that is never used is no read, so a handle that destructures both
 * and uses only one is reported. Use `spawner.string`, `spawner.lines` or `spawner.streamString` where only the output
 * matters (they read `stderr` and discard it until `stdout` ends) or `spawner.exitCode` where only the exit code does
 * (it reads and discards both until the process exits).
 */
export const requireChildProcessPipeDrain = defineRule({
  create: (context) => {
    return {
      VariableDeclarator: (node) => {
        if (leavesPipeFull(context.sourceCode, node)) {
          context.report({
            messageId: 'undrainedPipe',
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Require every piped output of a spawned process to be read concurrently, or the stream to be ignored or inherited.',
    },
    messages: {
      undrainedPipe:
        "This process handle is not shown to read its piped `stdout` and `stderr` concurrently (the rule cannot see forks, effects bound to a const or thunk elements), so a child that fills a pipe blocks and the run never ends. Read both at once, each as its own operand (`Effect.all([…], { concurrency: 'unbounded' })` or one at least as large as the collection over `handle.stdout` and `handle.stderr`, `Stream.merge` that halts on both ends, `Stream.mergeResult`, or a one-sided merge that `stdout` governs, as `Stream.drainFork(handle.stdout, handle.stderr)`, which reads `stderr` only until `stdout` ends, in a call or a pipeline step, or `handle.all`; a read cut short by `Stream.take` or `Stream.runHead` does not count), set the stream to `'ignore'` or `'inherit'` on the command, or use `spawner.string`, which discards `stderr` until `stdout` ends, or `spawner.exitCode`, which discards both until the process exits.",
    },
    type: 'problem',
  },
});
