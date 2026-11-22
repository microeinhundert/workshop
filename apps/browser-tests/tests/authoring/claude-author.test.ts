import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Option, Ref, Schema } from 'effect';

import { claudeAuthor } from '#src/authoring/claude-author.ts';
import { specWorkspace } from '#src/authoring/spec-workspace.ts';
import { Claude, type ClaudeTask } from '#src/claude/claude.ts';
import { packagePath } from '#src/package-paths.ts';
import { CaseIdSchema } from '#src/plan/case-id.ts';
import type { PlannedCase } from '#src/plan/plan.ts';

/**
 * The case Claude writes and judges a spec for.
 */
const PLANNED: PlannedCase = {
  bflBehaviour: 'success',
  id: CaseIdSchema.make('open-gallery'),
  scenario: [
    {
      builder: 'completed-generations',
      count: 1,
    },
  ],
  seededState: 'One completed generation.',
  steps: [
    {
      action: 'Open the gallery.',
      expected: 'It shows one generation.',
    },
  ],
  testPlanItem: Option.none(),
  userStory: 'As a user, I open the gallery, so that I see my generations.',
  usesOneOffBuilder: false,
};

/**
 * Claude's answers, in the order it gives them: the first spec, then the judgement that the app is at fault.
 */
const ANSWERS: readonly unknown[] = [
  {
    spec: 'test("gallery", () => {});',
  },
  {
    explanation: 'The gallery is empty.',
    fault: 'app',
  },
];

/**
 * A Claude that gives {@link ANSWERS} in order, decoded through each task's schema, and records every prompt.
 */
const scriptedClaude = Effect.fnUntraced(function* () {
  const prompts = yield* Ref.make<readonly string[]>([]);

  /**
   * Records the task's prompt and answers it with the next scripted answer.
   */
  const runTask = <Answer>(task: ClaudeTask<Answer>) => {
    return Effect.gen(function* () {
      const asked = yield* Ref.getAndUpdate(prompts, (previous) => {
        return [...previous, task.prompt];
      });

      return yield* Effect.orDie(Schema.decodeUnknownEffect(task.answer)(ANSWERS[asked.length]));
    });
  };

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
      const { claude, prompts } = yield* scriptedClaude();
      const workspace = yield* specWorkspace;

      const author = yield* claudeAuthor({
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
          video: Option.none(),
        },
        'locator not found',
      );

      const saved = yield* packagePath(spec);
      const judged = yield* prompts;
      const exists = yield* fileSystem.exists(saved);

      assert.isTrue(exists);
      assert.include(judged[1], `The spec ${saved} failed`);
    });
  });
});
