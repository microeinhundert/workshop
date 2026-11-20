import { AnthropicClient, AnthropicLanguageModel } from '@effect/ai-anthropic';
import { Config, Context, Effect, type FileSystem, Layer, type Path, type Redacted, type Schema, Stream } from 'effect';
import { type AiError, Chat, LanguageModel } from 'effect/ai';
import type { HttpClient } from 'effect/http';
import type { ChildProcessSpawner } from 'effect/process';

import type { FileAccess } from '#src/claude/file-access.ts';
import { fileToolHandlers } from '#src/claude/file-tool-handlers.ts';
import { FileTools } from '#src/claude/file-tools.ts';
import { ToolFailed } from '#src/tools/tool-failed.ts';

/**
 * Most model rounds Claude takes to explore before it gives its answer.
 */
const MAX_TURNS = 60;

/**
 * Most tokens Claude writes in one round, its thinking included.
 */
const MAX_OUTPUT_TOKENS = 32_000;

/**
 * What Claude is asked once it has explored: the answer, in the task's structure.
 */
const ANSWER_REQUEST = 'Give your answer now, in the required structure.';

/**
 * Environment variable the Anthropic API key is read from.
 */
const API_KEY_VARIABLE = 'ANTHROPIC_API_KEY';

/**
 * The JSON object an answer is written as.
 */
type AnswerEncoded = Readonly<Record<string, Schema.Json>>;

/**
 * One task for Claude: what to do, the rules it works under, the model that does it, what it may read, and the
 * schema its answer must satisfy.
 */
export interface ClaudeTask<Answer> {
  readonly access: FileAccess;
  readonly answer: Schema.Codec<Answer, AnswerEncoded>;
  readonly instructions: string;
  readonly model: string;
  readonly prompt: string;
}

/**
 * The conversation of a task: Claude explores with the file tools for up to `MAX_TURNS` rounds, then gives its
 * answer in the task's structure, decoded through the task's schema.
 */
const converse = <Answer>(task: ClaudeTask<Answer>) => {
  return Effect.gen(function* () {
    const tools = yield* FileTools;

    const chat = yield* Chat.fromPrompt([
      { content: task.instructions, role: 'system' },
      { content: task.prompt, role: 'user' },
    ]);

    yield* Stream.runDrain(chat.streamText({ maxSteps: MAX_TURNS, prompt: [], toolkit: tools }));

    const answer = yield* chat.generateObject({ objectName: 'answer', prompt: ANSWER_REQUEST, schema: task.answer });

    return answer.value;
  });
};

/**
 * Answers a task with the language model in context, reading only what the task's access allows.
 */
export const answerTask = <Answer>(task: ClaudeTask<Answer>) => {
  return Effect.flatMap(fileToolHandlers(task.access), (handlers) => {
    return Effect.provide(converse(task), handlers);
  });
};

/**
 * The failure of a task Claude did not finish with a usable answer.
 */
const claudeFailed = (error: AiError.AiError) => {
  return Effect.fail(ToolFailed.make({ message: `Claude did not complete its task: ${error.message}`, output: '' }));
};

/**
 * Fails before a task starts when the API key is missing, with what to do about it.
 */
const requireApiKey = Effect.mapError(Config.Redacted(API_KEY_VARIABLE), () => {
  return ToolFailed.make({ message: `${API_KEY_VARIABLE} is not set; Claude plans and writes the test cases with an Anthropic API key.`, output: '' });
});

/**
 * The task's model through the Anthropic API.
 */
const anthropicModel = Effect.fnUntraced(function* (model: string, apiKey: Redacted.Redacted) {
  const client = yield* AnthropicClient.make({ apiKey });

  return yield* Effect.provideService(AnthropicLanguageModel.make({ config: { max_tokens: MAX_OUTPUT_TOKENS }, model }), AnthropicClient.AnthropicClient, client);
});

/**
 * The services Claude's tools and its API client use.
 */
type ClaudeServices = ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | HttpClient.HttpClient | Path.Path;

/**
 * Claude through the Anthropic API, using the given services.
 */
const make = Effect.gen(function* () {
  const services = yield* Effect.context<ClaudeServices>();

  /**
   * Runs one task with the task's model and decodes its answer.
   */
  const runTask = Effect.fn('Claude.runTask')(function* <Answer>(task: ClaudeTask<Answer>): Effect.fn.Return<Answer, ToolFailed> {
    const apiKey = yield* requireApiKey;
    const model = yield* Effect.provideContext(anthropicModel(task.model, apiKey), services);

    return yield* answerTask(task).pipe(Effect.provideService(LanguageModel.LanguageModel, model), Effect.catchTag('AiError', claudeFailed), Effect.provideContext(services));
  });

  return { runTask };
});

/**
 * Claude as the CLI uses it: it works on one task at a time, reads the checkout and a scratch folder through its
 * file tools, and answers in a given structure. The CLI authenticates with `ANTHROPIC_API_KEY`.
 */
export class Claude extends Context.Service<Claude, Effect.Success<typeof make>>()('flux-person-compose-studio-browser-tests/claude/claude') {
  /**
   * Claude through the Anthropic API; needs the platform's file system, processes and HTTP client.
   */
  static readonly layerNoDeps = Layer.effect(Claude, make);
}
