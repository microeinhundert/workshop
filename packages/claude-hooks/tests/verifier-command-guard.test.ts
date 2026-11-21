import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema, Sink, Stdio, Stream } from 'effect';
import { TestConsole } from 'effect/testing';

import { BashToolCallSchema } from '#src/bash-tool-call.ts';
import { guardVerifierCommand } from '#src/verifier-command-guard.ts';

/**
 * Writes a Bash call as the JSON document Claude Code sends a PreToolUse hook.
 */
const encodeBashCall = Schema.encodeEffect(Schema.fromJsonString(BashToolCallSchema));

/**
 * The standard I/O of a hook process whose standard input carries the given text.
 */
const hookStdio = (input: Stream.Stream<string>) => {
  return Stdio.make({
    args: Effect.succeed([]),
    stderr: () => {
      return Sink.drain;
    },
    stdin: Stream.encodeText(input),
    stdout: () => {
      return Sink.drain;
    },
  });
};

/**
 * Runs the guard on the given standard input.
 */
const guardOn = (input: Stream.Stream<string>) => {
  return guardVerifierCommand.pipe(Effect.provideService(Stdio.Stdio, hookStdio(input)));
};

/**
 * The PreToolUse input of a Bash call of the given command.
 */
const bashCall = (command: string) => {
  return Stream.fromEffect(Effect.orDie(encodeBashCall({ tool_input: { command }, tool_name: 'Bash' })));
};

describe('Verifier command guard', () => {
  it.effect('lets a check run without printing anything', () => {
    return Effect.gen(function* () {
      yield* guardOn(bashCall('npm run check'));

      const errors = yield* TestConsole.errorLines;

      assert.lengthOf(errors, 0);
    });
  });

  it.effect('refuses another command and prints the reason for the agent', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(guardOn(bashCall('git push')));

      const errors = yield* TestConsole.errorLines;

      assert.strictEqual(failure._tag, 'CommandRefused');
      assert.deepStrictEqual(errors, [failure.message]);
    });
  });

  it.effect('reads only the command of an input with further fields', () => {
    return Effect.gen(function* () {
      yield* guardOn(Stream.make('{"hook_event_name":"PreToolUse","tool_input":{"command":"npm run lint","description":"Lint"},"tool_name":"Bash"}'));

      const errors = yield* TestConsole.errorLines;

      assert.lengthOf(errors, 0);
    });
  });

  it.effect('refuses input that is not a Bash call', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(guardOn(Stream.make('{"tool_input":{"file_path":"AGENTS.md"},"tool_name":"Read"}')));

      assert.strictEqual(failure._tag, 'HookInputInvalid');
    });
  });

  it.effect('refuses input that is not JSON', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(guardOn(Stream.make('npm run check')));

      assert.strictEqual(failure._tag, 'HookInputInvalid');
    });
  });
});
