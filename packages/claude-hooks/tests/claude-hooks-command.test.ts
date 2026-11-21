import { NodeServices } from '@effect/platform-node';
import { assert, describe, layer } from '@effect/vitest';
import { Effect, Schema, Sink, Stdio, Stream } from 'effect';
import { Command } from 'effect/cli';

import { BashToolCallSchema } from '#src/bash-tool-call.ts';
import { claudeHooksCommand } from '#src/claude-hooks-command.ts';

/**
 * Writes a Bash call as the JSON document Claude Code sends a PreToolUse hook.
 */
const encodeBashCall = Schema.encodeEffect(Schema.fromJsonString(BashToolCallSchema));

/**
 * The hooks command line, run on the given arguments.
 */
const claudeHooks = Command.runWith(claudeHooksCommand, { version: '0.0.0' });

/**
 * The standard I/O of a hook process that Claude Code sends a Bash call of the given command.
 */
const bashCallStdio = (command: string) => {
  return Stdio.make({
    args: Effect.succeed([]),
    stderr: () => {
      return Sink.drain;
    },
    stdin: Stream.encodeText(Stream.fromEffect(Effect.orDie(encodeBashCall({ tool_input: { command }, tool_name: 'Bash' })))),
    stdout: () => {
      return Sink.drain;
    },
  });
};

/**
 * Runs the hooks command line on the given arguments while Claude Code asks about a Bash call of the given command.
 */
const runHook = (args: readonly string[], command: string) => {
  return claudeHooks(args).pipe(Effect.provideService(Stdio.Stdio, bashCallStdio(command)));
};

layer(NodeServices.layer)('Claude hooks command', (it) => {
  describe('verifier-bash-guard', () => {
    it.effect('lets the verifier run a check', () => {
      return runHook(['verifier-bash-guard'], 'npm run check');
    });

    it.effect('refuses another command with the guard’s failure', () => {
      return Effect.gen(function* () {
        const failure = yield* Effect.flip(runHook(['verifier-bash-guard'], 'git push'));

        assert.strictEqual(failure._tag, 'CommandRefused');
      });
    });
  });

  it.effect('fails with its help when no hook is named', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(runHook([], 'npm run check'));

      assert.strictEqual(failure._tag, 'ShowHelp');
    });
  });

  it.effect('fails with its help for a hook it does not have', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(runHook(['unknown-hook'], 'npm run check'));

      assert.strictEqual(failure._tag, 'ShowHelp');
    });
  });
});
