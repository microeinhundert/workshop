import { AnthropicClient, AnthropicLanguageModel } from '@effect/ai-anthropic';
import { Array, Config, Context, Duration, Effect, FileSystem, Layer, Match, Path, type Redacted, Schedule, type Schema, Stream } from 'effect';
import { type AiError, Chat, LanguageModel } from 'effect/ai';
import { HttpClient, type HttpClientError } from 'effect/http';
import { ChildProcessSpawner } from 'effect/process';

import { fileToolHandlers } from '#src/features/claude/api/file-tool-handlers.ts';
import { ClaudeUnavailable } from '#src/features/claude/model/claude-failures.ts';
import type { FileAccess } from '#src/features/claude/model/file-access.ts';
import { FileTools } from '#src/features/claude/model/file-tools.ts';
import { ToolFailed } from '#src/shared/model/tool-failures.ts';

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
type AnswerEncoded = {
  readonly [Key in string]: Schema.Json;
};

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
const converse = Effect.fnUntraced(function* <Answer>(task: ClaudeTask<Answer>) {
  const fileTools = yield* FileTools;

  const chat = yield* Chat.fromPrompt([
    {
      content: task.instructions,
      role: 'system',
    },
    {
      content: task.prompt,
      role: 'user',
    },
  ]);

  yield* Stream.runDrain(
    chat.streamText({
      maxSteps: MAX_TURNS,
      prompt: [],
      toolkit: fileTools,
    }),
  );

  const answer = yield* chat.generateObject({
    objectName: 'answer',
    prompt: ANSWER_REQUEST,
    schema: task.answer,
  });

  return answer.value;
});

/**
 * Answers a task with the language model in context, reading only what the task's access allows.
 */
export const answerTask = <Answer>(task: ClaudeTask<Answer>) => {
  return Effect.flatMap(fileToolHandlers(task.access), (handlers) => {
    return Effect.provide(converse(task), handlers);
  });
};

/**
 * Claude unavailable for the reason it failed a task, which stops the run.
 */
const unavailable = (error: AiError.AiError) => {
  return (reason: AiError.AiErrorReason) => {
    return Effect.fail(
      ClaudeUnavailable.make({
        message: error.message,
        reason,
      }),
    );
  };
};

/**
 * The failure of a task Claude did not finish with a usable answer. The reasons that fail every task alike (the key,
 * the account's limits, an API that kept failing after every retry, a connection or URL that does not work) are
 * `ClaudeUnavailable`, which stops the run; any other, such as a request body that could not be encoded, is a tool
 * failure of this task.
 */
const claudeFailed = (error: AiError.AiError): Effect.Effect<never, ClaudeUnavailable | ToolFailed> => {
  return Match.value(error.reason).pipe(
    Match.tag('AuthenticationError', 'InternalProviderError', 'QuotaExhaustedError', 'RateLimitError', unavailable(error)),
    Match.when(
      {
        _tag: 'NetworkError',
        reason: Match.is('InvalidUrlError', 'TransportError'),
      },
      unavailable(error),
    ),
    Match.orElse(() => {
      return Effect.fail(
        ToolFailed.make({
          message: `Claude did not complete its task: ${error.message}`,
          output: '',
        }),
      );
    }),
  );
};

/**
 * Fails before a task starts when the API key is missing, with what to do about it.
 */
const readApiKey = Effect.mapError(Config.Redacted(API_KEY_VARIABLE), (cause) => {
  return ToolFailed.make({
    message: `${API_KEY_VARIABLE} is not set; Claude plans and writes the test cases with an Anthropic API key (${cause.message}).`,
    output: '',
  });
});

/**
 * The status the Anthropic API answers with while it is overloaded; a later attempt usually gets through.
 */
const OVERLOADED_STATUS = 529;

/**
 * The statuses a request is retried on: the transient ones `HttpClient.retryTransient` knows (timeout, rate limit,
 * server errors) and the API's overload. Each becomes a failure first, so one retry loop counts them all.
 */
const RETRIED_STATUSES = [408, 429, 500, 502, 503, 504, OVERLOADED_STATUS];

/**
 * Most times a request to the Anthropic API is retried after a transient failure.
 */
const MAX_RETRIES = 4;

/**
 * Longest pause a `Retry-After` header may ask for before the request fails instead of waiting.
 */
const MAX_RETRY_AFTER = Duration.minutes(1);

/**
 * Pause before the first retry, doubled for each one after it; a `Retry-After` header sets the minimum, and one that
 * asks for more than `MAX_RETRY_AFTER` ends the retries.
 */
const RETRY_SCHEDULE = Schedule.exponential(Duration.seconds(2)).pipe(Schedule.while(HttpClient.retryAfterAtMost(MAX_RETRY_AFTER)));

/**
 * Whether a request failed because the Anthropic API was overloaded.
 */
const isOverloaded = (error: HttpClientError.HttpClientError) => {
  return error.response?.status === OVERLOADED_STATUS;
};

/**
 * The HTTP client of the Anthropic API, which retries timeouts, rate limits, server errors, overload and lost
 * connections with back-off, at most `MAX_RETRIES` times in all, as Anthropic's own SDKs do, instead of failing the
 * task on the first one. Other statuses pass through to the provider, which reads their error bodies.
 */
const retryingClient = (client: HttpClient.HttpClient) => {
  return client.pipe(
    HttpClient.filterStatus((status) => {
      return !Array.contains(RETRIED_STATUSES, status);
    }),
    HttpClient.retryTransient({
      retryOn: 'errors-only',
      schedule: RETRY_SCHEDULE,
      times: MAX_RETRIES,
      while: isOverloaded,
    }),
  );
};

/**
 * The task's model through the Anthropic API.
 */
const anthropicModel = Effect.fnUntraced(function* (model: string, apiKey: Redacted.Redacted) {
  const client = yield* AnthropicClient.make({
    apiKey,
    transformClient: retryingClient,
  });

  return yield* Effect.provideService(
    AnthropicLanguageModel.make({
      config: {
        max_tokens: MAX_OUTPUT_TOKENS,
      },
      model,
    }),
    AnthropicClient.AnthropicClient,
    client,
  );
});

/**
 * The services Claude's tools and its API client use.
 */
type ClaudeServices = ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | HttpClient.HttpClient | Path.Path;

/**
 * Claude through the Anthropic API, using the given services.
 */
const make = Effect.gen(function* () {
  const services = yield* Effect.map(Effect.context<ClaudeServices>(), Context.pick(ChildProcessSpawner.ChildProcessSpawner, FileSystem.FileSystem, HttpClient.HttpClient, Path.Path));

  /**
   * Runs one task with the task's model and decodes its answer.
   */
  const runTask = Effect.fn('Claude.runTask')(function* <Answer>(task: ClaudeTask<Answer>): Effect.fn.Return<Answer, ClaudeUnavailable | ToolFailed> {
    const apiKey = yield* readApiKey;
    const model = yield* Effect.provideContext(anthropicModel(task.model, apiKey), services);

    return yield* answerTask(task).pipe(Effect.provideService(LanguageModel.LanguageModel, model), Effect.catchTag('AiError', claudeFailed), Effect.provideContext(services));
  });

  return {
    runTask,
  };
});

/**
 * Claude as the CLI uses it: it works on one task at a time, reads the checkout and a scratch folder through its
 * file tools, and answers in a given structure. The CLI authenticates with `ANTHROPIC_API_KEY`.
 */
export class Claude extends Context.Service<Claude>()('@microeinhundert/browser-tests/features/claude/api/claude', {
  make,
}) {
  /**
   * Claude through the Anthropic API; needs the platform's file system, processes and HTTP client.
   */
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
