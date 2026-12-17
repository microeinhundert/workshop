import { Effect, FileSystem, Option, Path } from 'effect';
import { Argument, Flag } from 'effect/cli';

import { PositiveIntSchema } from '#src/features/config/model/browser-tests-options.ts';
import type { PlanningOptions } from '#src/features/plan/lib/planner.ts';
import { ToolFailed } from '#src/shared/model/tool-failures.ts';

/**
 * The Claude model that plans the cases and writes their specs where `--model` names none.
 */
const DEFAULT_MODEL = 'claude-sonnet-5-5';

/**
 * The most cases a run executes where `--max-cases` names no other number.
 */
const DEFAULT_MAX_CASES = 5;

/**
 * The flags `plan` and `run` share: the tested URL, the pull request, what to tell Claude about the site, and how much
 * to plan with which model.
 */
export const planningFlags = {
  context: Flag.String('context').pipe(Flag.optional, Flag.withDescription('A Markdown file that tells Claude what the site is and where its code lives')),
  maxCases: Flag.Int('max-cases').pipe(Flag.withSchema(PositiveIntSchema), Flag.withDefault(DEFAULT_MAX_CASES), Flag.withDescription('Most cases to run; the items of the pull request\'s "## Test plan" always run')),
  model: Flag.String('model').pipe(Flag.withDefault(DEFAULT_MODEL), Flag.withDescription('The Claude model that plans the cases and writes their specs')),
  pr: Flag.Int('pr').pipe(Flag.withSchema(PositiveIntSchema), Flag.withDescription('The number of the pull request, in the repository of the working directory')),
  url: Argument.String('url').pipe(Argument.withDescription("The URL the pull request's site is served at, such as http://localhost:8787")),
};

/**
 * What the planning flags hold once parsed.
 */
export interface PlanningRequest {
  readonly context: Option.Option<string>;
  readonly maxCases: number;
  readonly model: string;
  readonly url: string;
}

/**
 * The options of a planning: the working directory as the checkout Claude reads, with the text of the context file
 * where `--context` names one. A context file that cannot be read fails before Claude is asked anything.
 */
export const planningOptions = Effect.fnUntraced(function* ({ context, maxCases, model, url }: PlanningRequest) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const text = yield* Effect.transposeOption(
    Option.map(context, (file) => {
      return fileSystem.readFileString(path.resolve(file)).pipe(
        Effect.mapError((cause) => {
          return ToolFailed.make({
            message: `Could not read the context file ${file}: ${cause.message}`,
            output: '',
          });
        }),
      );
    }),
  );

  const options: PlanningOptions = {
    checkout: path.resolve('.'),
    context: text,
    maxCases,
    model,
    url,
  };

  return options;
});
