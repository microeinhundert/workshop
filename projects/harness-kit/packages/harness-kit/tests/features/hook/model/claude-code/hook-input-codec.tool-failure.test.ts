import { assert, describe, it } from '@effect/vitest';
import { decodeJson } from '@microeinhundert/test-kit';
import { Effect, Option } from 'effect';

import { decodeHookInput, encodeHookInput, HookInputSchema, SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';

describe('Hook input codec of a tool call that failed', () => {
  it.effect('reads a Bash call that failed with its command, the text of the error and whether it ended in an abort', () => {
    return Effect.gen(function* () {
      const input = yield* decodeHookInput(
        String.raw`{"session_id":"abc-123","transcript_path":"/tmp/t.jsonl","cwd":"/work/repo","permission_mode":"default","hook_event_name":"PostToolUseFailure","tool_name":"Bash","tool_input":{"command":"npm test"},"tool_use_id":"toolu_01","error":"Exit code 1\nError: Cannot find module 'express'","is_interrupt":false,"duration_ms":4187}`,
      );

      assert.deepStrictEqual(
        input,
        HookInputSchema.cases.PostToolUseFailure.make({
          agentId: Option.none(),
          agentType: Option.none(),
          cwd: '/work/repo',
          error: "Exit code 1\nError: Cannot find module 'express'",
          isInterrupt: Option.some(false),
          sessionId: SessionIdSchema.make('abc-123'),
          toolInput: {
            command: Option.some('npm test'),
            filePath: Option.none(),
            notebookPath: Option.none(),
            raw: {
              command: 'npm test',
            },
          },
          toolName: 'Bash',
          toolUseId: Option.some('toolu_01'),
          transcriptPath: '/tmp/t.jsonl',
        }),
      );
    });
  });

  it.effect('reads a failed call that does not say whether it ended in an abort, and writes it as it was sent', () => {
    return Effect.gen(function* () {
      const payload = '{"hook_event_name":"PostToolUseFailure","cwd":"/work/repo","session_id":"abc-123","transcript_path":"/tmp/t.jsonl","tool_input":{"file_path":"/work/repo/a.ts"},"tool_name":"Read","tool_use_id":"toolu_01","error":"File does not exist."}';

      const input = yield* decodeHookInput(payload);
      const written = yield* encodeHookInput(input);
      const sent = yield* decodeJson(payload);
      const again = yield* decodeJson(written);

      assert.deepStrictEqual(HookInputSchema.guards.PostToolUseFailure(input) ? input.isInterrupt : Option.some(true), Option.none());
      assert.deepStrictEqual(again, sent);
    });
  });
});
