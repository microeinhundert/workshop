import { Array, Effect, FileSystem, Option, Path } from 'effect';

import { Claude } from '#src/features/claude/api/claude.ts';
import { requireSelectedCases } from '#src/features/plan/model/case-selection.ts';
import { CandidatePlanSchema } from '#src/features/plan/model/plan.ts';
import { PLANNING_INSTRUCTIONS } from '#src/features/plan/model/planning-instructions.ts';
import { testPlanItems } from '#src/features/plan/model/test-plan-section.ts';
import type { PullRequest } from '#src/features/pull-request/model/pull-request.ts';

/**
 * Separates the sections of a prompt by a blank line.
 */
const PROMPT_SECTION_SEPARATOR = '\n\n';

/**
 * What a planning works with: the checkout Claude reads, the tested URL, what the person running it says about the
 * site (its context), the model that plans and the most cases to run.
 */
export interface PlanningOptions {
  readonly checkout: string;
  readonly context: Option.Option<string>;
  readonly maxCases: number;
  readonly model: string;
  readonly url: string;
}

/**
 * Writes the pull request into the scratch folder, where Claude reads it, and returns the prompt that names its files:
 * a diff can be far larger than a prompt should carry.
 */
const writePullRequest = Effect.fnUntraced(function* (pullRequest: PullRequest, scratch: string, { context, url }: PlanningOptions) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const description = path.join(scratch, 'pull-request.md');
  const diff = path.join(scratch, 'pull-request.diff');

  yield* fileSystem.writeFileString(description, `# ${pullRequest.title}\n\n${pullRequest.body}\n`);
  yield* fileSystem.writeFileString(diff, pullRequest.diff);

  const task = `Plan the browser tests for pull request #${pullRequest.number}. Its title and body are in ${description}, its diff is in ${diff}. The site is served at ${url}.`;

  const about = Option.map(context, (text) => {
    return `What the person running the tests says about the site:\n\n${text}`;
  });

  return Array.join([task, ...Option.toArray(about)], PROMPT_SECTION_SEPARATOR);
});

/**
 * Plans the test cases of a pull request: Claude reads the pull request and the checkout and proposes cases, the
 * items of the body's `## Test plan` section are required, and the cap decides which of Claude's own cases run.
 * Nothing is executed.
 */
export const planPullRequest = Effect.fn('planPullRequest')(function* (pullRequest: PullRequest, options: PlanningOptions) {
  const claude = yield* Claude;
  const fileSystem = yield* FileSystem.FileSystem;

  const scratch = yield* fileSystem.makeTempDirectoryScoped({
    prefix: 'browser-tests-plan-',
  });

  const prompt = yield* writePullRequest(pullRequest, scratch, options);

  const candidate = yield* claude.runTask({
    access: {
      checkout: options.checkout,
      scratch,
    },
    answer: CandidatePlanSchema,
    instructions: PLANNING_INSTRUCTIONS,
    model: options.model,
    prompt,
  });

  return yield* Effect.fromResult(
    requireSelectedCases(candidate, {
      maxCases: options.maxCases,
      testPlanItems: testPlanItems(pullRequest.body),
    }),
  );
}, Effect.scoped);
