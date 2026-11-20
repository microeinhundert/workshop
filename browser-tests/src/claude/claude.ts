import { type Options, query, type SDKMessage } from '@anthropic-ai/claude-agent-sdk';
import { Array, Cause, Config, Context, Effect, Layer, Option, Schema, Stream } from 'effect';

import { decideToolCall, type FileAccess, OFFERED_TOOLS, ToolTargetSchema } from '#src/claude/file-access.ts';
import { ToolFailed } from '#src/tools/tool-failed.ts';

/**
 * Most turns Claude takes for one task before the task counts as failed.
 */
const MAX_TURNS = 60;

/**
 * One task for Claude: what to do, the rules it works under, the model that does it, where it may read and write,
 * and the schema its answer must satisfy.
 */
export interface ClaudeTask<Answer> {
  readonly access: FileAccess;
  readonly answer: Schema.Codec<Answer, unknown>;
  readonly instructions: string;
  readonly model: string;
  readonly prompt: string;
}

/**
 * Reads the target of a tool call from the input Claude gave the tool.
 */
const decodeToolTarget = Schema.decodeUnknownOption(ToolTargetSchema);

/**
 * What Claude is told when a tool call's input cannot be read.
 */
const UNREADABLE_INPUT = { behavior: 'deny' as const, message: 'The tool input names no readable path.' };

/**
 * The failure of a task Claude did not finish with a usable answer.
 */
const claudeFailed = (reason: string) => {
  return ToolFailed.make({ message: `Claude did not complete its task: ${reason}`, output: '' });
};

/**
 * The Agent SDK options of a task: Claude Code's own harness with only the file tools, every call decided by the
 * task's file access, no settings or memory from the machine, and the answer forced into the task's JSON Schema.
 */
const taskOptions = <Answer>(task: ClaudeTask<Answer>): Options => {
  const decide = decideToolCall(task.access);

  return {
    additionalDirectories: [task.access.scratch],
    canUseTool: (toolName, input) => {
      const decision = Option.match(decodeToolTarget(input), {
        onNone: () => {
          return UNREADABLE_INPUT;
        },
        onSome: (target) => {
          return decide(toolName, target);
        },
      });

      return Promise.resolve(decision);
    },
    cwd: task.access.checkout,
    maxTurns: MAX_TURNS,
    model: task.model,
    outputFormat: { schema: Schema.toJsonSchemaDocument(task.answer).schema, type: 'json_schema' },
    permissionMode: 'default',
    persistSession: false,
    settingSources: [],
    systemPrompt: task.instructions,
    tools: OFFERED_TOOLS,
  };
};

/**
 * The structured answer of a finished task, or the reason it has none.
 */
const structuredAnswer = (messages: readonly SDKMessage[]) => {
  const result = Array.findLast(messages, (message) => {
    return message.type === 'result';
  });

  return Option.match(result, {
    onNone: () => {
      return Effect.fail(claudeFailed('the session ended without a result.'));
    },
    onSome: (message) => {
      if (message.subtype !== 'success') {
        return Effect.fail(claudeFailed(`the session ended with ${message.subtype}.`));
      }

      return Effect.succeed(message.structured_output);
    },
  });
};

/**
 * Environment variable the Agent SDK reads the Anthropic API key from.
 */
const API_KEY_VARIABLE = 'ANTHROPIC_API_KEY';

/**
 * Fails before a session starts when the API key is missing, with what to do about it.
 */
const requireApiKey = Effect.mapError(Config.Redacted(API_KEY_VARIABLE), () => {
  return ToolFailed.make({ message: `${API_KEY_VARIABLE} is not set; Claude plans and writes the test cases with an Anthropic API key.`, output: '' });
});

/**
 * An Agent SDK session for the task, closed with the calling scope: an interrupted task stops Claude and its
 * process at once instead of after Claude's next message.
 */
const session = <Answer>(task: ClaudeTask<Answer>) => {
  return Effect.acquireRelease(
    Effect.sync(() => {
      return query({ options: taskOptions(task), prompt: task.prompt });
    }),
    (opened) => {
      return Effect.sync(() => {
        opened.close();
      });
    },
  );
};

/**
 * Every message of the task's session.
 */
const sessionMessages = <Answer>(task: ClaudeTask<Answer>) => {
  return Effect.flatMap(session(task), (opened) => {
    return Stream.runCollect(
      Stream.fromAsyncIterable(opened, (cause) => {
        return claudeFailed(Cause.pretty(Cause.die(cause)));
      }),
    );
  });
};

/**
 * Runs a task with the Agent SDK and decodes its answer through the JSON codec its JSON Schema was derived from; an
 * answer that does not satisfy the schema fails the task.
 */
const runTask = Effect.fn('Claude.runTask')(function* <Answer>(task: ClaudeTask<Answer>) {
  const decode = Schema.decodeUnknownEffect(Schema.toCodecJson(task.answer));
  yield* requireApiKey;

  const messages = yield* Effect.scoped(sessionMessages(task));

  const answer = yield* structuredAnswer(messages);

  return yield* Effect.mapError(decode(answer), (cause) => {
    return ToolFailed.make({ message: 'Claude returned an answer that does not match the expected structure.', output: cause.message });
  });
});

/**
 * Claude as the CLI uses it: it works on one task at a time with read access to the checkout and write access to a
 * scratch folder, and answers in a given structure. The CLI authenticates with `ANTHROPIC_API_KEY`.
 */
export class Claude extends Context.Service<Claude, { readonly runTask: typeof runTask }>()('flux-person-compose-studio-browser-tests/claude/claude') {
  /**
   * Claude through the Agent SDK.
   */
  static readonly layer = Layer.succeed(Claude, Claude.of({ runTask }));
}
