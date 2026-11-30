import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { AgentIdSchema, decodeHookEnvelope, decodeHookInput, HookInputSchema, SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';

describe('Hook input codec', () => {
  it.effect('reads a PreToolUse call of Bash with its command, ignoring the fields it does not name', () => {
    return Effect.gen(function* () {
      const input = yield* decodeHookInput('{"session_id":"abc-123","transcript_path":"/tmp/t.jsonl","cwd":"/work/repo","hook_event_name":"PreToolUse","permission_mode":"default","tool_name":"Bash","tool_input":{"command":"git push","description":"Push"}}');

      assert.deepStrictEqual(
        input,
        HookInputSchema.cases.PreToolUse.make({
          agentId: Option.none(),
          agentType: Option.none(),
          cwd: '/work/repo',
          event: 'PreToolUse',
          sessionId: SessionIdSchema.make('abc-123'),
          toolInput: {
            command: Option.some('git push'),
            filePath: Option.none(),
            issueIdOrKey: Option.none(),
            notebookPath: Option.none(),
          },
          toolName: 'Bash',
          toolResponse: Option.none(),
          transcriptPath: '/tmp/t.jsonl',
        }),
      );
    });
  });

  it.effect('reads the file of an Edit call after it ran, with what the tool answered', () => {
    return Effect.gen(function* () {
      const input = yield* decodeHookInput('{"session_id":"abc-123","transcript_path":"/tmp/t.jsonl","cwd":"/work/repo","hook_event_name":"PostToolUse","tool_name":"Edit","tool_input":{"file_path":"/work/repo/a.ts"},"tool_response":{"success":true}}');

      assert.deepStrictEqual(
        input,
        HookInputSchema.cases.PostToolUse.make({
          agentId: Option.none(),
          agentType: Option.none(),
          cwd: '/work/repo',
          event: 'PostToolUse',
          sessionId: SessionIdSchema.make('abc-123'),
          toolInput: {
            command: Option.none(),
            filePath: Option.some('/work/repo/a.ts'),
            issueIdOrKey: Option.none(),
            notebookPath: Option.none(),
          },
          toolName: 'Edit',
          toolResponse: Option.some({
            success: true,
          }),
          transcriptPath: '/tmp/t.jsonl',
        }),
      );
    });
  });

  it.effect('reads the issue an MCP tracker tool names in its input', () => {
    return Effect.gen(function* () {
      const input = yield* decodeHookInput(
        '{"session_id":"abc-123","transcript_path":"/tmp/t.jsonl","cwd":"/work/repo","hook_event_name":"PostToolUse","tool_name":"mcp__atlassian__transitionJiraIssue","tool_input":{"issueIdOrKey":"T-12","transition":{"id":"31"}},"tool_response":"done"}',
      );

      assert.deepStrictEqual(HookInputSchema.guards.PostToolUse(input) ? [input.toolInput.issueIdOrKey, input.toolResponse] : [], [Option.some('T-12'), Option.some('done')]);
    });
  });

  it.effect.each([
    {
      event: 'SessionStart',
      payload: '{"session_id":"abc-123","transcript_path":"/tmp/t.jsonl","cwd":"/work/repo","hook_event_name":"SessionStart","source":"startup"}',
    },
    {
      event: 'UserPromptSubmit',
      payload: '{"session_id":"abc-123","transcript_path":"/tmp/t.jsonl","cwd":"/work/repo","hook_event_name":"UserPromptSubmit","prompt":"Fix the build"}',
    },
    {
      event: 'Stop',
      payload: '{"session_id":"abc-123","transcript_path":"/tmp/t.jsonl","cwd":"/work/repo","hook_event_name":"Stop","stop_hook_active":false}',
    },
  ])('reads a $event call', ({ event, payload }) => {
    return Effect.gen(function* () {
      const input = yield* decodeHookInput(payload);

      assert.strictEqual(input.event, event);
    });
  });

  it.effect('reads the agent of a subagent stop and whether a stop hook already blocked', () => {
    return Effect.gen(function* () {
      const input = yield* decodeHookInput('{"session_id":"abc-123","transcript_path":"/tmp/t.jsonl","cwd":"/work/repo","hook_event_name":"SubagentStop","stop_hook_active":true,"agent_id":"a1","agent_type":"verifier","last_assistant_message":"Done."}');

      assert.deepStrictEqual(
        input,
        HookInputSchema.cases.SubagentStop.make({
          agentId: Option.some(AgentIdSchema.make('a1')),
          agentType: Option.some('verifier'),
          cwd: '/work/repo',
          event: 'SubagentStop',
          lastAssistantMessage: Option.some('Done.'),
          sessionId: SessionIdSchema.make('abc-123'),
          stopHookActive: true,
          transcriptPath: '/tmp/t.jsonl',
        }),
      );
    });
  });

  it.effect('fails on a payload without the fields of its event', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(decodeHookInput('{"session_id":"abc-123","transcript_path":"/tmp/t.jsonl","cwd":"/work/repo","hook_event_name":"PreToolUse"}'));

      assert.strictEqual(failure._tag, 'SchemaError');
    });
  });

  it.effect('reads the event of a payload that lacks the rest', () => {
    return Effect.gen(function* () {
      const envelope = yield* decodeHookEnvelope('{"hook_event_name":"Stop"}');

      assert.strictEqual(envelope.hook_event_name, 'Stop');
    });
  });
});
