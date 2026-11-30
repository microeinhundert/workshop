import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Schema } from 'effect';

import { AgentIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { LaunchSchema, runningBackgroundAgents } from '#src/features/session/model/background-agents.ts';

/**
 * A transcript line of a user message, such as a background agent's completion notice.
 */
const NoticeSchema = Schema.Struct({
  message: Schema.Struct({
    content: Schema.String,
    role: Schema.Literal('user'),
  }),
});

/**
 * Writes a launch as the transcript line Claude Code records.
 */
const encodeLaunch = Schema.encodeEffect(Schema.fromJsonString(LaunchSchema));

/**
 * Writes a user message as a transcript line.
 */
const encodeNotice = Schema.encodeEffect(Schema.fromJsonString(NoticeSchema));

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
 * The transcript line of a background agent's completion notice.
 */
const finished = (agentId: string) => {
  return encodeNotice({
    message: {
      content: `<task-notification>\n<task-id>${agentId}</task-id>\n<status>completed</status>\n</task-notification>`,
      role: 'user',
    },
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
  it.effect('names a background agent launched and not yet finished', () => {
    return Effect.gen(function* () {
      const transcript = yield* transcriptOf([launched('a1'), launched('a2'), finished('a1')]);

      assert.deepStrictEqual(runningBackgroundAgents(transcript), [AgentIdSchema.make('a2')]);
    });
  });

  it.effect('names none once every launched agent has finished', () => {
    return Effect.gen(function* () {
      const transcript = yield* transcriptOf([launched('a1'), finished('a1')]);

      assert.deepStrictEqual(runningBackgroundAgents(transcript), []);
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
