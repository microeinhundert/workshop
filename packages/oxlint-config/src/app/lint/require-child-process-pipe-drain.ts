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
 * Requires a spawned process to have every piped output read concurrently: `stdout` and `stderr` both, in one
 * `Effect.all` or `Effect.forEach` with a concurrency of two or more or merged with `Stream.merge` or
 * `Stream.drainFork` (also in a pipeline: `handle.stdout.pipe(Stream.drainFork(handle.stderr), Stream.runDrain)`), or `all` (both interleaved), unless its command sets a stream to `'ignore'` or `'inherit'` (also as
 * `{ stream: 'ignore' }`). A child's pipe is emptied only by a reader, so a child that writes more than the pipe holds
 * blocks and its run never ends, and reading one pipe to its end before the other leaves the second full; reading only
 * the exit code leaves both full. The rule reads a handle bound by `const handle = yield* spawner.spawn(command)` or
 * destructured from it (also at the start of a pipeline or inside a handle-preserving wrapper such as `Effect.catch` or
 * `Effect.mapError`) in the function that declares it, for a command written in place as `ChildProcess.make(…)`, tagging
 * a template or bound to a `const`, with options written out. A command or options it cannot see, a handle that is
 * passed to a call or returned are not reported. A destructured stream that is never used is no read, so a handle that
 * destructures both and uses only one is reported. Use `spawner.string`,
 * `spawner.lines`, `spawner.streamString` or `spawner.exitCode` where only the output or the exit code matters: they
 * drain what they do not return.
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
        "This process handle does not read its piped `stdout` and `stderr` concurrently, so a child that fills a pipe blocks and the run never ends. Read both at once (`Effect.all([…], { concurrency: 2 })` over `handle.stdout` and `handle.stderr`, `Stream.merge`, `Stream.drainFork`, in a call or a pipeline step, or `handle.all`), set the stream to `'ignore'` or `'inherit'` on the command, or use `spawner.string` or `spawner.exitCode`, which drain what they do not return.",
    },
    type: 'problem',
  },
});
