import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Function, Match, Path, Ref, Schema, Stream } from 'effect';
import { LanguageModel, type Prompt } from 'effect/ai';

import { answerTask } from '#src/claude/claude.ts';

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
 * A model that reads the gallery page in its first round, stops exploring in its second, and answers "passed";
 * `seen` receives the tool results the answer was asked with.
 */
const scriptedModel = (seen: Ref.Ref<readonly string[]>) => {
  return LanguageModel.make({
    generateText: (options) => {
      return Effect.as(Ref.set(seen, toolResultTexts(options.prompt)), [
        {
          text: '{"verdict":"passed"}',
          type: 'text' as const,
        },
      ]);
    },
    streamText: (options) => {
      if (hasToolResult(options.prompt)) {
        return Stream.make({
          reason: 'stop' as const,
          type: 'finish' as const,
          usage: NO_USAGE,
        });
      }

      return Stream.make(
        {
          id: 'read-1',
          name: 'read_file',
          params: {
            path: 'site/gallery.tsx',
          },
          type: 'tool-call' as const,
        },
        {
          reason: 'tool-calls' as const,
          type: 'finish' as const,
          usage: NO_USAGE,
        },
      );
    },
  });
};

layer(NodeServices.layer)('Claude tasks', (it) => {
  it.effect('answers in the task structure after reading the files it asked for', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const checkout = yield* fileSystem.makeTempDirectoryScoped();
      const seen = yield* Ref.make<readonly string[]>([]);

      yield* fileSystem.makeDirectory(path.join(checkout, 'site'));
      yield* fileSystem.writeFileString(path.join(checkout, 'site/gallery.tsx'), 'Your collection starts here.');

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
      assert.deepStrictEqual(shown, ['Your collection starts here.']);
    });
  });
});
