import { Effect, Function, Option, Stdio } from 'effect';

import { answerConfiguredHook } from '#src/app/cli/configured-hook.ts';
import { hookCall } from '#src/app/cli/hook-call.ts';
import { loadChunk } from '#src/shared/lib/bundle-chunk.ts';

/**
 * The command line, loaded on demand: `vp pack` writes it and the subcommands into chunks of their own, which a hook
 * call never loads.
 */
const commandLine = Effect.gen(function* () {
  const { runCommandLine } = yield* loadChunk(() => {
    return import('#src/app/cli/command-line.ts');
  });

  return yield* runCommandLine;
});

/**
 * What the bin runs: a hook call in the form a hook configuration writes it (`hookCall`) answered directly, since Claude
 * Code waits for it before every tool call, and every other command line by the `effect/cli` command line, which
 * answers the same hook call the same way.
 */
export const harnessKitProgram = Effect.gen(function* () {
  const stdio = yield* Stdio.Stdio;
  const args = yield* stdio.args;

  return yield* Option.match(hookCall(args), {
    onNone: Function.constant(commandLine),
    onSome: ({ config, event }) => {
      return answerConfiguredHook(event, config);
    },
  });
});
