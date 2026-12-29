import { assert, describe, it } from '@effect/vitest';
import { encodeJson } from '@microeinhundert/test-kit';
import { Array, Effect, Option, Schema } from 'effect';

import { AgentIdSchema, decodeHookEnvelope, decodeHookInput, encodeHookInput, HookEventSchema, type HookInput, HookInputSchema, SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { encodeIndentedJson } from '#src/shared/model/protocol-schema.ts';

/**
 * The id of the tool call an input names; the text `no tool call` for an input of another event.
 */
const toolUseIdOf = (input: HookInput) => {
  if (!HookInputSchema.isAnyOf(['PreToolUse'])(input)) {
    return Option.some('no tool call');
  }

  return input.toolUseId;
};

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
          sessionId: SessionIdSchema.make('abc-123'),
          toolInput: {
            command: Option.some('git push'),
            filePath: Option.none(),
            notebookPath: Option.none(),
            raw: {
              command: 'git push',
              description: 'Push',
            },
          },
          toolName: 'Bash',
          toolResponse: Option.none(),
          toolUseId: Option.none(),
          transcriptPath: '/tmp/t.jsonl',
        }),
      );
    });
  });

  it.effect('reads a tool call whose id is not a text as a call without one', () => {
    return Effect.gen(function* () {
      const inputs = yield* Effect.forEach(
        [
          null,
          17,
          {
            id: 'toolu_01',
          },
        ],
        (id) => {
          return Effect.flatMap(
            encodeJson({
              cwd: '/work/repo',
              hook_event_name: 'PreToolUse',
              session_id: 'abc-123',
              tool_input: {
                command: 'ls',
              },
              tool_name: 'Bash',
              tool_use_id: id,
              transcript_path: '/tmp/t.jsonl',
            }),
            decodeHookInput,
          );
        },
        {
          concurrency: 1,
        },
      );

      const ids = Array.map(inputs, toolUseIdOf);

      assert.deepStrictEqual(ids, [Option.none(), Option.none(), Option.none()]);
    });
  });

  it.effect('reads the file of an Edit call after it ran, with what the tool answered and the id of the call', () => {
    return Effect.gen(function* () {
      const input = yield* decodeHookInput(
        '{"session_id":"abc-123","transcript_path":"/tmp/t.jsonl","cwd":"/work/repo","hook_event_name":"PostToolUse","tool_name":"Edit","tool_input":{"file_path":"/work/repo/a.ts"},"tool_response":{"success":true},"tool_use_id":"toolu_01"}',
      );

      assert.deepStrictEqual(
        input,
        HookInputSchema.cases.PostToolUse.make({
          agentId: Option.none(),
          agentType: Option.none(),
          cwd: '/work/repo',
          sessionId: SessionIdSchema.make('abc-123'),
          toolInput: {
            command: Option.none(),
            filePath: Option.some('/work/repo/a.ts'),
            notebookPath: Option.none(),
            raw: {
              file_path: '/work/repo/a.ts',
            },
          },
          toolName: 'Edit',
          toolResponse: Option.some({
            success: true,
          }),
          toolUseId: Option.some('toolu_01'),
          transcriptPath: '/tmp/t.jsonl',
        }),
      );
    });
  });

  it.effect("keeps an MCP tool's whole input as Claude Code sent it, so a Policy reads the tool's own fields", () => {
    return Effect.gen(function* () {
      const payload =
        '{"session_id":"abc-123","transcript_path":"/tmp/t.jsonl","cwd":"/work/repo","hook_event_name":"PostToolUse","tool_name":"mcp__atlassian__transitionJiraIssue","tool_input":{"issueIdOrKey":"T-12","transition":{"id":"31"}},"tool_response":"done"}';

      const input = yield* decodeHookInput(payload);
      const written = yield* encodeHookInput(input);

      assert.deepStrictEqual(HookInputSchema.guards.PostToolUse(input) ? [input.toolInput.raw, input.toolResponse] : [], [
        {
          issueIdOrKey: 'T-12',
          transition: {
            id: '31',
          },
        },
        Option.some('done'),
      ]);
      assert.include(written, '"tool_input":{"issueIdOrKey":"T-12","transition":{"id":"31"}}');
    });
  });

  it.effect('writes the fields a Policy reads by name over the rest of the input', () => {
    return Effect.gen(function* () {
      const written = yield* encodeHookInput(
        HookInputSchema.cases.PreToolUse.make({
          agentId: Option.none(),
          agentType: Option.none(),
          cwd: '/work/repo',
          sessionId: SessionIdSchema.make('abc-123'),
          toolInput: {
            command: Option.some('git status'),
            filePath: Option.none(),
            notebookPath: Option.none(),
            raw: {
              command: 'git push',
              description: 'Status',
            },
          },
          toolName: 'Bash',
          toolResponse: Option.none(),
          toolUseId: Option.none(),
          transcriptPath: '/tmp/t.jsonl',
        }),
      );

      assert.include(written, '"hook_event_name":"PreToolUse"');
      assert.include(written, '"tool_input":{"command":"git status","description":"Status"}');
    });
  });

  it.effect('leaves out a field a Policy reads by name when it is none, whatever the rest of the input holds', () => {
    return Effect.gen(function* () {
      const written = yield* encodeHookInput(
        HookInputSchema.cases.PreToolUse.make({
          agentId: Option.none(),
          agentType: Option.none(),
          cwd: '/work/repo',
          sessionId: SessionIdSchema.make('abc-123'),
          toolInput: {
            command: Option.none(),
            filePath: Option.none(),
            notebookPath: Option.none(),
            raw: {
              command: 'git push',
              file_path: '/work/repo/a.ts',
              pattern: 'TODO',
            },
          },
          toolName: 'Grep',
          toolResponse: Option.none(),
          toolUseId: Option.none(),
          transcriptPath: '/tmp/t.jsonl',
        }),
      );

      assert.include(written, '"tool_input":{"pattern":"TODO"}');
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

      assert.strictEqual(input._tag, event);
    });
  });

  it.effect('reads the agent of a subagent stop and whether a stop hook already blocked', () => {
    return Effect.gen(function* () {
      const input = yield* decodeHookInput(
        '{"session_id":"abc-123","transcript_path":"/tmp/t.jsonl","cwd":"/work/repo","hook_event_name":"SubagentStop","stop_hook_active":true,"agent_id":"a1","agent_type":"verifier","agent_transcript_path":"/tmp/t/subagents/agent-a1.jsonl","last_assistant_message":"Done."}',
      );

      assert.deepStrictEqual(
        input,
        HookInputSchema.cases.SubagentStop.make({
          agentId: Option.some(AgentIdSchema.make('a1')),
          agentTranscriptPath: Option.some('/tmp/t/subagents/agent-a1.jsonl'),
          agentType: Option.some('verifier'),
          cwd: '/work/repo',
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

  it('names every event the codec reads, in name order', () => {
    assert.deepStrictEqual(HookEventSchema.literals, ['PostToolUse', 'PostToolUseFailure', 'PreToolUse', 'SessionStart', 'Stop', 'SubagentStop', 'UserPromptSubmit']);
  });

  it.effect('reads the event of a payload that lacks the rest', () => {
    return Effect.gen(function* () {
      const envelope = yield* decodeHookEnvelope('{"hook_event_name":"Stop"}');

      assert.strictEqual(envelope.hook_event_name, 'Stop');
    });
  });

  it.effect('describes the id of a tool call in the JSON Schema of its input', () => {
    return Effect.gen(function* () {
      const { schema } = Schema.toJsonSchemaDocument(HookInputSchema);
      const text = yield* encodeIndentedJson(schema);

      assert.include(text, '"tool_use_id": {\n');
      assert.match(text, /"tool_use_id": \{\s+"description": "The id of the tool call/u);
    });
  });
});
