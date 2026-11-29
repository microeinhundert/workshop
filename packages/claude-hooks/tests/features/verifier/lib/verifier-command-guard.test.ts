import { assert, describe, it } from '@effect/vitest';
import { Effect, Stdio, Stream } from 'effect';

import { guardVerifierCommand } from '#src/features/verifier/lib/verifier-command-guard.ts';
import { bashCall, hookStdio } from '#tests/helpers/hook-input.ts';

/**
 * Runs the guard on the given standard input.
 */
const guardOn = (input: Stream.Stream<string>) => {
  return guardVerifierCommand.pipe(Effect.provideService(Stdio.Stdio, hookStdio(input)));
};

describe('Verifier command guard', () => {
  it.effect('lets a check run', () => {
    return guardOn(bashCall('npm run check'));
  });

  it.effect('refuses another command with the command it refused', () => {
    return Effect.gen(function* () {
      const failure = yield* guardOn(bashCall('git push')).pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'CommandRefused');
      assert.include(failure.message, 'Blocked: git push');
    });
  });

  it.effect('reads only the command of an input with further fields', () => {
    return guardOn(Stream.make('{"hook_event_name":"PreToolUse","tool_input":{"command":"npm run lint","description":"Lint"},"tool_name":"Bash"}'));
  });

  it.effect('refuses input that is not a Bash call', () => {
    return Effect.gen(function* () {
      const failure = yield* guardOn(Stream.make('{"tool_input":{"file_path":"AGENTS.md"},"tool_name":"Read"}')).pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'HookInputInvalid');
    });
  });

  it.effect('refuses input that is not JSON', () => {
    return Effect.gen(function* () {
      const failure = yield* guardOn(Stream.make('npm run check')).pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'HookInputInvalid');
    });
  });
});
