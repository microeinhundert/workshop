import { Effect, type Option, Schema } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';
import { Digest } from 'effect/crypto';

import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { contentDigests } from '#src/shared/api/content-digests.ts';
import { runEngine } from '#src/shared/api/engine-process.ts';
import { readEngineResult } from '#src/shared/api/engine-result.ts';
import { builtStage } from '#src/shared/lib/stage-readiness.ts';
import { requireSameContent, requireSavedContent } from '#src/shared/model/content-digests.ts';
import { requireCleanRun } from '#src/shared/model/engine-result.ts';
import type { EngineRun } from '#src/shared/model/engine-run.ts';
import { generateRun } from '#src/shared/model/engine-runs.ts';

/**
 * Steps of the Generator by name, joined by commas (`Materials,Map`): the names are registered in C++, so the command
 * line checks only their form.
 */
const GeneratorSteps = Schema.String.check(
  Schema.isPattern(/^[A-Za-z]\w*(?:,[A-Za-z]\w*)*$/u, {
    expected: 'step names joined by commas, such as Materials,Map',
  }),
);

/**
 * The flags of `generate`.
 */
interface GenerateFlags {
  readonly only: Option.Option<string>;
  readonly twice: boolean;
}

/**
 * Runs a run of the Generator headless and passes on the result file it wrote into the log folder, since a run that
 * exits with 0 may still have failed: fails with `EngineRunUnclean` where the engine does not call the run ok or it
 * logged an error.
 */
const generateOnce = Effect.fn('generateOnce')(function* (run: EngineRun, logs: string) {
  const pid = yield* runEngine(run);
  const result = yield* readEngineResult(logs, pid);

  yield* Effect.fromResult(requireCleanRun(run.title, result));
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
 * same steps and compares what the two runs saved: fails with `ContentNotSaved` where the first run saved no file, and
 * with `ContentNotReproducible`, naming every file of `Content/` whose bytes differ or that only one run saved, where
 * the second run saved any otherwise or none at all.
 */
const generate = Effect.fn('generate')(function* ({ only, twice }: GenerateFlags) {
  const { engine, stage } = yield* builtStage;
  const run = generateRun(engine, stage, only);

  yield* generateOnce(run, stage.editorLogs);

  if (!twice) {
    return;
  }

  const first = yield* savedContent(stage.content);

  yield* generateOnce(run, stage.editorLogs);

  const second = yield* contentDigests(stage.content);

  yield* Effect.fromResult(requireSameContent(first, second));
});

/**
 * `generate`: runs the Generator, which writes the stage's content.
 */
export const generateCommand = Command.make(
  'generate',
  {
    only: schemaFlag(Primitive.String, 'only', GeneratorSteps).pipe(
      Flag.optional,
      Flag.withMetavar('Step,Step'),
      Flag.withDescription('Run only these steps of the Generator, by name and joined by commas: ShowCollection, Textures, Materials, Meshes, Crowd, Map or a step a package registers'),
    ),
    twice: Flag.Boolean('twice').pipe(Flag.withDefault(false), Flag.withDescription('Run the Generator a second time and fail, naming each file, where the second run saves any file of Content/ otherwise than the first')),
  },
  generate,
).pipe(Command.withDescription("Run the Generator headless: it writes the stage's meshes, materials and map into Content/, and passes on the run's result file"), Command.provide(Digest.layerWebCrypto));
