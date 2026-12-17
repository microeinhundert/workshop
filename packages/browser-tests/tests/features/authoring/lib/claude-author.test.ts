import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Option, pipe, Ref, Schema, String } from 'effect';

import { specWorkspace } from '#src/features/authoring/api/spec-workspace.ts';
import { claudeAuthor } from '#src/features/authoring/lib/claude-author.ts';
import { Claude, type ClaudeTask } from '#src/features/claude/api/claude.ts';
import { CaseIdSchema } from '#src/features/plan/model/case-id.ts';
import type { PlannedCase } from '#src/features/plan/model/plan.ts';

/**
 * The case Claude writes and judges a spec for.
 */
const PLANNED: PlannedCase = {
  id: CaseIdSchema.make('open-library'),
  startPath: '/',
  steps: [
    {
      action: 'Open the library.',
      expected: 'It shows one image.',
    },
  ],
  testPlanItem: Option.none(),
  userStory: 'As a user, I open the library, so that I see my images.',
};

/**
 * Claude's answers, in the order it gives them: the first spec, then the judgement that the app is at fault.
 */
const ANSWERS: readonly unknown[] = [
  {
    spec: 'test("library", () => {});',
  },
  {
    explanation: 'The library is empty.',
    fault: 'app',
  },
];

/**
 * A Claude that gives {@link ANSWERS} in order, decoded through each task's schema, and records every prompt.
 */
const scriptedClaude = Effect.gen(function* () {
  const prompts = yield* Ref.make<readonly string[]>([]);

  /**
   * Records the task's prompt and answers it with the next scripted answer.
   */
  const runTask = Effect.fnUntraced(function* <Answer>(task: ClaudeTask<Answer>) {
    const asked = yield* Ref.getAndUpdate(prompts, (previous) => {
      return [...previous, task.prompt];
    });

    return yield* Effect.orDie(Schema.decodeUnknownEffect(task.answer)(ANSWERS[asked.length]));
  });

  return {
    claude: Claude.of({
      runTask,
    }),
    prompts: Ref.get(prompts),
  };
});

layer(NodeServices.layer)('Claude author', (it) => {
  it.effect('names the failed spec by the path it was saved at', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { claude, prompts } = yield* scriptedClaude;
      const workspace = yield* specWorkspace('/checkout');

      const author = yield* claudeAuthor({
        context: Option.none(),
        model: 'claude-sonnet-5-5',
        planned: PLANNED,
        workspace,
      }).pipe(Effect.provideService(Claude, claude));

      const spec = yield* author.firstSpec;

      yield* author.judge(
        spec,
        {
          failure: Option.some('locator not found'),
          screenshot: Option.none(),
          trace: Option.none(),
        },
        'locator not found',
      );

      const judged = yield* prompts;
      const exists = yield* fileSystem.exists(spec);

      assert.isTrue(exists);
      assert.include(judged[1], `The spec ${spec} failed`);
    });
  });

  it.effect('tells Claude what the person running the tests says about the site, in every prompt', () => {
    return Effect.gen(function* () {
      const { claude, prompts } = yield* scriptedClaude;
      const workspace = yield* specWorkspace('/checkout');

      const author = yield* claudeAuthor({
        context: Option.some('The site is the fixture site of tests/fixtures.'),
        model: 'claude-sonnet-5-5',
        planned: PLANNED,
        workspace,
      }).pipe(Effect.provideService(Claude, claude));

      const spec = yield* author.firstSpec;

      yield* author.judge(
        spec,
        {
          failure: Option.some('locator not found'),
          screenshot: Option.some('/output/failure.png'),
          trace: Option.none(),
        },
        'locator not found',
      );

      const asked = yield* prompts;

      assert.lengthOf(asked, 2);
      assert.isTrue(
        Array.every(asked, (prompt) => {
          return pipe(prompt, String.includes('The site is the fixture site of tests/fixtures.'));
        }),
      );
      assert.include(asked[1], 'The screenshot of the failure is /output/failure.png');
    });
  });
});
