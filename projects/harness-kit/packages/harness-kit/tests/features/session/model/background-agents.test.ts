import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Schema, String } from 'effect';

import { AgentIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { LaunchSchema, NoticeSchema, runningBackgroundAgents } from '#src/features/session/model/background-agents.ts';

/**
 * A tool result in the transcript: a user message whose content is a list of blocks.
 */
const ToolResultSchema = Schema.Struct({
  message: Schema.Struct({
    content: Schema.Array(
      Schema.Struct({
        content: Schema.String,
        type: Schema.Literal('tool_result'),
      }),
    ),
    role: Schema.Literal('user'),
  }),
  type: Schema.Literal('user'),
});

/**
 * Writes a launch as the transcript line Claude Code records.
 */
const encodeLaunch = Schema.encodeEffect(Schema.fromJsonString(LaunchSchema));

/**
 * Writes a notice as a transcript line.
 */
const encodeNotice = Schema.encodeEffect(Schema.fromJsonString(NoticeSchema));

/**
 * Writes a tool result as a transcript line.
 */
const encodeToolResult = Schema.encodeEffect(Schema.fromJsonString(ToolResultSchema));

/**
 * Writes any JSON as a transcript line: an object or array on one line, since JSON text holds no line break.
 */
const encodeNoise = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * The text of a background agent's completion notice.
 */
const notification = (agentId: string) => {
  return `<task-notification>\n<task-id>${agentId}</task-id>\n<status>completed</status>\n</task-notification>`;
};

/**
 * The transcript line of a background agent's launch.
 */
const launched = (agentId: string) => {
  return encodeLaunch({
    toolUseResult: {
      agentId: AgentIdSchema.make(agentId),
      status: 'async_launched',
    },
  });
};

/**
 * The transcript line of a background agent's completion notice, queued for the agent as Claude Code records it.
 */
const finished = (agentId: string) => {
  return encodeNotice({
    attachment: {
      prompt: notification(agentId),
      type: 'queued_command',
    },
    type: 'attachment',
  });
};

/**
 * The transcript line of a background agent's completion notice, delivered as a user message.
 */
const finishedAsMessage = (agentId: string) => {
  return encodeNotice({
    message: {
      content: notification(agentId),
      role: 'user',
    },
    type: 'user',
  });
};

/**
 * The transcript line of a tool result that quotes the given text, such as a file holding a notice.
 */
const toolResultQuoting = (text: string) => {
  return encodeToolResult({
    message: {
      content: [
        {
          content: text,
          type: 'tool_result',
        },
      ],
      role: 'user',
    },
    type: 'user',
  });
};

/**
 * A transcript of the given lines.
 */
const transcriptOf = (lines: readonly Effect.Effect<string, Schema.SchemaError>[]) => {
  return Effect.map(
    Effect.all(lines, {
      concurrency: 1,
    }),
    Array.join('\n'),
  );
};

describe('runningBackgroundAgents', () => {
  it.effect.prop('names the same agents whatever lines that are neither a launch nor a notice stand between the others', [Schema.Array(Schema.Json)], ([values]) => {
    return Effect.gen(function* () {
      const noise = yield* Effect.forEach(
        values,
        (value) => {
          return encodeNoise(value);
        },
        {
          concurrency: 1,
        },
      );

      const marked = yield* transcriptOf([launched('a1'), launched('a2'), finished('a1')]);
      const mixed = Array.join([...noise, ...String.split(marked, '\n'), ...noise], '\n');

      assert.deepStrictEqual(runningBackgroundAgents(mixed), [AgentIdSchema.make('a2')]);
    });
  });

  it.effect('names a background agent launched and not yet finished', () => {
    return Effect.gen(function* () {
      const transcript = yield* transcriptOf([launched('a1'), launched('a2'), finished('a1')]);

      assert.deepStrictEqual(runningBackgroundAgents(transcript), [AgentIdSchema.make('a2')]);
    });
  });

  it.effect('names none once every launched agent has finished, by a queued notice or a user message', () => {
    return Effect.gen(function* () {
      const transcript = yield* transcriptOf([launched('a1'), launched('a2'), finished('a1'), finishedAsMessage('a2')]);

      assert.deepStrictEqual(runningBackgroundAgents(transcript), []);
    });
  });

  it.effect('a tool result that quotes a task id finishes no agent', () => {
    return Effect.gen(function* () {
      const transcript = yield* transcriptOf([launched('a1'), toolResultQuoting(notification('a1')), toolResultQuoting('<task-id>a1</task-id>')]);

      assert.deepStrictEqual(runningBackgroundAgents(transcript), [AgentIdSchema.make('a1')]);
    });
  });

  it.effect('ignores a finished agent never launched, a line that is no JSON and an empty transcript', () => {
    return Effect.gen(function* () {
      const transcript = yield* transcriptOf([finished('a3'), Effect.succeed('not json'), Effect.succeed('')]);

      assert.deepStrictEqual(runningBackgroundAgents(transcript), []);
      assert.deepStrictEqual(runningBackgroundAgents(''), []);
    });
  });
});
