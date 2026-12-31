import { Console, Effect, HashMap, Option, Schema } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';
import { Digest } from 'effect/crypto';

import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { inEngineTurn } from '#src/features/engine-line/api/engine-line.ts';
import { runUnattended } from '#src/features/engine-runs/api/engine-process.ts';
import { explainedResult } from '#src/features/engine-runs/api/engine-result.ts';
import type { UnattendedRun } from '#src/features/engine-runs/model/engine-run.ts';
import { generateRun } from '#src/features/engine-runs/model/engine-runs.ts';
import { savedDigests } from '#src/features/generator/api/content-digests.ts';
import { generatorSteps } from '#src/features/generator/api/generator-steps.ts';
import { keepContent } from '#src/features/generator/api/kept-content.ts';
import { requireSameContent, requireSavedContent } from '#src/features/generator/model/content-digests.ts';
import { ContentUnreadable } from '#src/features/generator/model/content-failures.ts';
import { failedGenerator } from '#src/features/generator/model/generator-errors.ts';
import { requireRegisteredSteps } from '#src/features/generator/model/generator-steps.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';
import { builtStage } from '#src/shared/lib/stage-readiness.ts';
import { counted } from '#src/shared/model/counted.ts';
import type { ProjectLayout } from '#src/shared/model/project-layout.ts';

/**
 * Steps of the Generator by name, joined by commas (`Materials,StageMap`): the flag
 * checks their form, and the command the names against the steps the C++ registers.
 */
const GeneratorSteps = Schema.String.check(
  Schema.isPattern(/^[A-Za-z]\w*(?:,[A-Za-z]\w*)*$/u, {
    expected: 'step names joined by commas, such as Materials,StageMap',
  }),
);

/**
 * The flags of `generate`.
 */
interface GenerateFlags {
  readonly list: boolean;
  readonly only: Option.Option<string>;
  readonly twice: boolean;
}

/**
 * Prints the steps the Generator registers, one a line, as its C++ sources name them.
 */
const listSteps = Effect.gen(function* () {
  const stageProject = yield* StageProject;
  const steps = yield* generatorSteps(stageProject.sources);

  yield* Effect.forEach(
    steps,
    (step) => {
      return Console.log(step);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * The steps named for `--only`, once each is one the Generator's C++ sources register: fails with
 * `GeneratorStepUnknown`, naming the steps there are, before the engine starts.
 */
const registeredOnly = Effect.fnUntraced(function* (only: Option.Option<string>) {
  if (Option.isNone(only)) {
    return only;
  }

  const stageProject = yield* StageProject;
  const steps = yield* generatorSteps(stageProject.sources);
  const registered = yield* Effect.fromResult(requireRegisteredSteps(only.value, steps));

  return Option.some(registered);
});

/**
 * The digests of what the first run of the Generator saved into `Content/`, as it lists them, to set beside a second
 * run's: fails with `ContentUnreadable` where they cannot be read, and with `ContentNotSaved` where it saved no file.
 */
const savedContent = Effect.fn('savedContent')(function* (stage: ProjectLayout) {
  const digests = yield* savedDigests(stage.content, stage.savedList);

  return yield* Effect.fromResult(requireSavedContent(stage.content, digests));
});

/**
 * Runs the Generator once, cleanly, with no earlier run's list of saved files left to read for its own: fails with
 * `MaterialsBroken`, which holds the compiler's errors, where it ends because materials do not compile, with
 * `GeneratorFailed`, which names the step and its error, where it ends with another error of its own, and with
 * `ContentUnreadable`, naming the list and the cause, where an earlier run's list cannot be removed.
 */
const runOnce = (run: UnattendedRun, stage: ProjectLayout) => {
  return runUnattended(run, explainedResult(failedGenerator)).pipe(
    // The one error of the platform's that a run passes on as it is: that of the list it clears.
    Effect.catchTag('PlatformError', (cause) => {
      return Effect.fail(
        ContentUnreadable.make({
          message: `An earlier run's list of the files it saved, ${stage.savedList}, could not be removed before the run: ${cause.message}`,
        }),
      );
    }),
  );
};

/**
 * After a first run of the Generator, keeps a copy of what it saved below `Saved/`, runs it again and compares the
 * files each run saved, as each lists them, so that a file an earlier run left in `Content/` counts for neither, and
 * prints how many both saved alike, so that a run of few steps does not read as one of the whole content: fails
 * with `ContentNotSaved` where the first run saved no file, with `ContentNotKept` where its copy cannot be made, and
 * with `ContentNotReproducible`, naming every file whose bytes differ or that only one run saved and where the first
 * run's copy is, where the second run saved any otherwise or none at all.
 */
const runAgain = Effect.fnUntraced(function* (run: UnattendedRun, stage: ProjectLayout) {
  const first = yield* savedContent(stage);

  yield* keepContent(stage.content, stage.firstRunContent);
  yield* runOnce(run, stage);

  const second = yield* savedDigests(stage.content, stage.savedList);

  yield* Effect.fromResult(requireSameContent(first, second, stage.firstRunContent));
  yield* Console.log(`saved ${counted(HashMap.size(second), 'file')} of Content/ alike in both runs`);
});

/**
 * Runs the Generator of the built project, every step or only those named, and with `--twice` again with the same
 * steps, as {@link runAgain} does, in the same turn on the engine line, so that no other run writes `Content/` between
 * the two: fails with `GeneratorStepUnknown` where a step named is none the Generator registers.
 */
const runGenerator = Effect.fnUntraced(function* ({ only, twice }: GenerateFlags) {
  const steps = yield* registeredOnly(only);
  const { engine, stage } = yield* builtStage;
  const run = generateRun(engine, stage, steps);

  const again = Effect.when(runAgain(run, stage), Effect.succeed(twice));

  yield* inEngineTurn(run.title, Effect.andThen(runOnce(run, stage), again));
});

/**
 * Runs the Generator as {@link runGenerator} does, or with `--list` prints its steps instead and runs nothing.
 */
const generate = Effect.fn('generate')(function* (flags: GenerateFlags) {
  if (flags.list) {
    return yield* listSteps;
  }

  return yield* runGenerator(flags);
});

/**
 * `generate`: runs the Generator, which writes the stage's content.
 */
export const generateCommand = Command.make(
  'generate',
  {
    list: Flag.Boolean('list').pipe(Flag.withDefault(false), Flag.withDescription("Print the Generator's steps, as its C++ sources register them, and run nothing")),
    only: schemaFlag(Primitive.String, 'only', GeneratorSteps).pipe(Flag.optional, Flag.withMetavar('Step,Step'), Flag.withDescription('Run only these steps of the Generator, by name and joined by commas, each one that --list prints')),
    twice: Flag.Boolean('twice').pipe(
      Flag.withDefault(false),
      Flag.withDescription('Run the Generator a second time and fail, naming each file, where the second run saves any file of Content/ otherwise than the first, whose Content/ it keeps in Saved/Generator/FirstRun'),
    ),
  },
  generate,
).pipe(Command.withDescription("Run the Generator headless: it writes the stage's meshes, materials and map into Content/, and passes on the run's result file"), Command.provide(Digest.layerWebCrypto));
