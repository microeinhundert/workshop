import { Effect, FileSystem, Path } from 'effect';

import { Claude } from '#src/features/claude/api/claude.ts';
import { requireSelectedCases } from '#src/features/plan/model/case-selection.ts';
import { CandidatePlanSchema } from '#src/features/plan/model/plan.ts';
import { PLANNING_INSTRUCTIONS } from '#src/features/plan/model/planning-instructions.ts';
import { testPlanItems } from '#src/features/plan/model/test-plan-section.ts';
import type { PullRequest } from '#src/features/pull-request/api/pull-requests.ts';
import { repositoryPath } from '#src/shared/lib/package-paths.ts';

/**
 * What a planning works with: the model that plans and the most cases to run.
 */
export interface PlanningOptions {
  readonly maxCases: number;
  readonly model: string;
}

/**
 * Writes the pull request into the scratch folder, where Claude reads it: a diff can be far larger than a prompt
 * should carry.
 */
const writePullRequest = Effect.fnUntraced(function* (pullRequest: PullRequest, scratch: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const description = path.join(scratch, 'pull-request.md');
  const diff = path.join(scratch, 'pull-request.diff');

  yield* fileSystem.writeFileString(description, `# ${pullRequest.title}\n\n${pullRequest.body}\n`);
  yield* fileSystem.writeFileString(diff, pullRequest.diff);

  return `Plan the browser tests for pull request #${pullRequest.number}. Its title and body are in ${description}, its diff is in ${diff}.`;
});

/**
 * Plans the test cases of a pull request: Claude reads the pull request and the checkout and proposes cases, the
 * items of the body's `## Test plan` section are required, and the cap decides which of Claude's own cases run.
 * Nothing is executed.
 */
export const planPullRequest = Effect.fn('planPullRequest')(function* (pullRequest: PullRequest, { maxCases, model }: PlanningOptions) {
  const claude = yield* Claude;
  const fileSystem = yield* FileSystem.FileSystem;
  const checkout = yield* repositoryPath;

  const scratch = yield* fileSystem.makeTempDirectoryScoped({
    prefix: 'browser-tests-plan-',
  });

  const prompt = yield* writePullRequest(pullRequest, scratch);

  const candidate = yield* claude.runTask({
    access: {
      checkout,
      scratch,
    },
    answer: CandidatePlanSchema,
    instructions: PLANNING_INSTRUCTIONS,
    model,
    prompt,
  });

  return yield* Effect.fromResult(
    requireSelectedCases(candidate, {
      maxCases,
      testPlanItems: testPlanItems(pullRequest.body),
    }),
  );
}, Effect.scoped);
