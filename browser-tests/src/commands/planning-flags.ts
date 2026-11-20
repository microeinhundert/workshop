import { Schema } from 'effect';
import { Flag } from 'effect/cli';

/**
 * Model that plans and writes specs unless the caller picks another.
 */
const DEFAULT_MODEL = 'claude-sonnet-5-5';

/**
 * Most cases a run executes unless the caller picks another number.
 */
const DEFAULT_MAX_CASES = 5;

/**
 * `--pr`: the pull request to plan for.
 */
export const pullRequestFlag = Flag.Int('pr').pipe(Flag.withDescription('Number of the pull request'), Flag.withSchema(Schema.Int.check(Schema.isGreaterThan(0))));

/**
 * `--max-cases`: the most cases to run; planned cases beyond it are listed as not tested.
 */
export const maxCasesFlag = Flag.Int('max-cases').pipe(
  Flag.withDescription('Most cases to run; test plan items of the pull request always run'),
  Flag.withSchema(Schema.Int.check(Schema.isGreaterThan(0))),
  Flag.withDefault(DEFAULT_MAX_CASES),
);

/**
 * `--model`: the Claude model that plans.
 */
export const modelFlag = Flag.String('model').pipe(Flag.withDescription('Claude model that plans the cases'), Flag.withDefault(DEFAULT_MODEL));
