import { Console, Effect, Option, Schema } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';
import { Digest } from 'effect/crypto';

import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { contentDigests } from '#src/shared/api/content-digests.ts';
import { runEngineCleanly } from '#src/shared/api/engine-result.ts';
import { generatorSteps } from '#src/shared/api/generator-steps.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';
import { builtStage } from '#src/shared/lib/stage-readiness.ts';
import { requireSameContent, requireSavedContent } from '#src/shared/model/content-digests.ts';
import { generateRun } from '#src/shared/model/engine-runs.ts';
import { requireRegisteredSteps } from '#src/shared/model/generator-steps.ts';

/**
 * Steps of the Generator by name, joined by commas (`Materials,StageMap`): the flag checks their form, and the command
 * the names against the steps the C++ registers.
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
 * The digests of what the first run of the Generator saved into `Content/`, to set beside a second run's: fails with
 * `ContentUnreadable` where it cannot be read, and with `ContentNotSaved` where it holds no file.
 */
const savedContent = Effect.fn('savedContent')(function* (content: string) {
  const digests = yield* contentDigests(content);

  return yield* Effect.fromResult(requireSavedContent(content, digests));
});

/**
 * Runs the Generator of the built project, every step or only those named, and with `--twice` runs it again with the
 * same steps and compares what the two runs saved: fails with `GeneratorStepUnknown` where a step named is none the
 * Generator registers, with `ContentNotSaved` where the first run saved no file, and with `ContentNotReproducible`,
 * naming every file of `Content/` whose bytes differ or that only one run saved, where the second run saved any
 * otherwise or none at all.
 */
const runGenerator = Effect.fnUntraced(function* ({ only, twice }: GenerateFlags) {
  const steps = yield* registeredOnly(only);
  const { engine, stage } = yield* builtStage;
  const run = generateRun(engine, stage, steps);

  yield* runEngineCleanly(run, stage.editorLogs);

  if (!twice) {
    return;
  }

  const first = yield* savedContent(stage.content);

  yield* runEngineCleanly(run, stage.editorLogs);

  const second = yield* contentDigests(stage.content);

  yield* Effect.fromResult(requireSameContent(first, second));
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
    twice: Flag.Boolean('twice').pipe(Flag.withDefault(false), Flag.withDescription('Run the Generator a second time and fail, naming each file, where the second run saves any file of Content/ otherwise than the first')),
  },
  generate,
).pipe(Command.withDescription("Run the Generator headless: it writes the stage's meshes, materials and map into Content/, and passes on the run's result file"), Command.provide(Digest.layerWebCrypto));
