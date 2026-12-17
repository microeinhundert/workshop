import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, ConfigProvider, Effect, Function, Match, Ref, Schema, Stream } from 'effect';
import { LanguageModel, type Prompt } from 'effect/ai';
import { HttpClient, HttpClientResponse } from 'effect/http';

import { answerTask, Claude } from '#src/features/claude/api/claude.ts';
import { ClaudeUnavailable } from '#src/features/claude/model/claude-failures.ts';

/**
 * The answer the scripted model gives.
 */
const VerdictSchema = Schema.Struct({
  verdict: Schema.Literals(['failed', 'passed']),
});

/**
 * Token counts of a scripted round, which the conversation does not read.
 */
const NO_USAGE = {
  inputTokens: {},
  outputTokens: {},
};

/**
 * Whether the conversation so far holds an answered tool call.
 */
const hasToolResult = (prompt: Prompt.Prompt) => {
  return Array.some(prompt.content, (message) => {
    return message.role === 'tool';
  });
};

/**
 * The text of one part of a tool result's model output: a text part's text, nothing for a file.
 */
const outputTexts = (output: Prompt.ToolModelOutputPart): readonly string[] => {
  return Match.value(output).pipe(
    Match.discriminatorsExhaustive('type')({
      file: Function.constant([]),
      text: ({ text }) => {
        return [text];
      },
    }),
  );
};

/**
 * The text a tool result showed the model.
 */
const shownTexts = (part: Prompt.ToolMessagePart): readonly string[] => {
  return Match.value(part).pipe(
    Match.discriminatorsExhaustive('type')({
      'tool-approval-response': Function.constant([]),
      'tool-result': ({ modelOutput }) => {
        return Array.flatMap(modelOutput ?? [], outputTexts);
      },
    }),
  );
};

/**
 * The text of every tool result the conversation holds, as the model received it.
 */
const toolResultTexts = (prompt: Prompt.Prompt) => {
  return Array.flatMap(prompt.content, (message) => {
    return Match.value(message).pipe(
      Match.discriminatorsExhaustive('role')({
        assistant: Function.constant([]),
        system: Function.constant([]),
        tool: ({ content }) => {
          return Array.flatMap(content, shownTexts);
        },
        user: Function.constant([]),
      }),
    );
  });
};

/**
 * A model that reads the library page in its first round, stops exploring in its second, and answers "passed";
 * `seen` receives the tool results the answer was asked with.
 */
const scriptedModel = (seen: Ref.Ref<readonly string[]>) => {
  return LanguageModel.make({
    generateText: (options) => {
      return Effect.as(Ref.set(seen, toolResultTexts(options.prompt)), [
        {
          text: '{"verdict":"passed"}',
          type: 'text',
        },
      ]);
    },
    streamText: (options) => {
      if (hasToolResult(options.prompt)) {
        return Stream.make({
          reason: 'stop',
          type: 'finish',
          usage: NO_USAGE,
        });
      }

      return Stream.make(
        {
          id: 'read-1',
          name: 'read_file',
          params: {
            path: 'site/library.tsx',
          },
          type: 'tool-call',
        },
        {
          reason: 'tool-calls',
          type: 'finish',
          usage: NO_USAGE,
        },
      );
    },
  });
};

/**
 * An Anthropic API that answers every request with the given status, error and headers, as the real one does.
 */
const anthropicAnswering = (status: number, type: string, headers: { readonly [name: string]: string }) => {
  return HttpClient.make((request) => {
    return Effect.succeed(
      HttpClientResponse.fromWeb(
        request,
        Response.json(
          {
            error: {
              message: `The stand-in answers ${type}.`,
              type,
            },
            type: 'error',
          },
          {
            headers,
            status,
          },
        ),
      ),
    );
  });
};

/**
 * How a task fails against an Anthropic API that answers every request with the given status and error.
 */
const taskFailureAgainst = Effect.fnUntraced(function* (
  status: number,
  type: string,
  headers: {
    readonly [name: string]: string;
  } = {},
) {
  const checkout = yield* temporaryDirectory();
  const claude = yield* Effect.provideService(Claude.make, HttpClient.HttpClient, anthropicAnswering(status, type, headers));

  return yield* claude
    .runTask({
      access: {
        checkout,
        scratch: checkout,
      },
      answer: VerdictSchema,
      instructions: 'Judge the case.',
      model: 'claude-sonnet-5-5',
      prompt: 'Did it pass?',
    })
    .pipe(
      Effect.flip,
      Effect.provideService(
        ConfigProvider.ConfigProvider,
        ConfigProvider.fromUnknown({
          ANTHROPIC_API_KEY: 'stand-in-key',
        }),
      ),
    );
});

layer(NodeServices.layer)('Claude tasks', (it) => {
  it.effect('reports Claude as unavailable, with the reason, when the API refuses the key', () => {
    return Effect.gen(function* () {
      const failure = yield* taskFailureAgainst(401, 'authentication_error');

      assert.instanceOf(failure, ClaudeUnavailable);
      assert.strictEqual(failure.reason._tag, 'AuthenticationError');
    });
  });

  it.effect('stops retrying, instead of waiting, when the API asks for a pause longer than a minute', () => {
    return Effect.gen(function* () {
      // The test clock never advances on its own, so a retry that waited for the pause would never finish.
      const failure = yield* taskFailureAgainst(429, 'rate_limit_error', {
        'retry-after': '120',
      });

      assert.instanceOf(failure, ClaudeUnavailable);
      assert.strictEqual(failure.reason._tag, 'RateLimitError');
    });
  });

  it.effect('fails only the task when the API rejects its request', () => {
    return Effect.gen(function* () {
      const failure = yield* taskFailureAgainst(400, 'invalid_request_error');

      assert.strictEqual(failure._tag, 'ToolFailed');
      assert.include(failure.message, 'Claude did not complete its task');
    });
  });

  it.effect('answers in the task structure after reading the files it asked for', () => {
    return Effect.gen(function* () {
      const checkout = yield* temporaryDirectory({
        'site/library.tsx': 'Your library starts here.',
      });

      const seen = yield* Ref.make<readonly string[]>([]);

      const task = {
        access: {
          checkout,
          scratch: checkout,
        },
        answer: VerdictSchema,
        instructions: 'Judge the case.',
        model: 'scripted',
        prompt: 'Did it pass?',
      };

      const model = yield* scriptedModel(seen);
      const answer = yield* Effect.provideService(answerTask(task), LanguageModel.LanguageModel, model);

      const shown = yield* Ref.get(seen);

      assert.deepStrictEqual(answer, {
        verdict: 'passed',
      });
      assert.deepStrictEqual(shown, ['Your library starts here.']);
    });
  });
});
