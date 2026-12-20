import { Array, Effect, type Option, Schema } from 'effect';
import { Command, Flag } from 'effect/cli';
import { Digest } from 'effect/crypto';

import { contentDigests } from '#src/shared/api/content-digests.ts';
import { runEngine } from '#src/shared/api/engine-process.ts';
import { readEngineResult } from '#src/shared/api/engine-result.ts';
import { builtStage } from '#src/shared/lib/stage-readiness.ts';
import { changedFiles } from '#src/shared/model/content-digests.ts';
import { requireCleanRun } from '#src/shared/model/engine-result.ts';
import { generateRun } from '#src/shared/model/engine-runs.ts';
import { ContentNotReproducible } from '#src/shared/model/stage-failures.ts';

/**
 * Steps of the Generator by name, joined by commas (`Materials,Map`): the names are registered in C++, so the command
 * line checks only their form.
 */
const GeneratorSteps = Schema.String.check(Schema.isPattern(/^[A-Za-z]\w*(?:,[A-Za-z]\w*)*$/u));

/**
 * The flags of `generate`.
 */
interface GenerateFlags {
  readonly only: Option.Option<string>;
  readonly twice: boolean;
}

/**
 * Runs the Generator of the built project headless once, every step or only those named, and passes on the result file
 * the run wrote, since a run that exits with 0 may still have failed: fails with `EngineRunUnclean` where the engine
 * does not call the run ok or it logged an error.
 */
const generateOnce = Effect.fn('generateOnce')(function* (only: Option.Option<string>) {
  const { engine, stage } = yield* builtStage;
  const run = generateRun(engine, stage, only);
  const pid = yield* runEngine(run);
  const result = yield* readEngineResult(stage.editorLogs, pid);

  yield* Effect.fromResult(requireCleanRun(run.title, result));
});

/**
 * Runs the Generator, and with `--twice` runs it again and compares what the two runs saved: fails with
 * `ContentNotReproducible`, naming every file of `Content/` whose bytes differ or that only one run saved.
 */
const generate = Effect.fn('generate')(function* ({ only, twice }: GenerateFlags) {
  yield* generateOnce(only);

  if (!twice) {
    return;
  }

  const { stage } = yield* builtStage;
  const first = yield* contentDigests(stage.content);

  yield* generateOnce(only);

  const second = yield* contentDigests(stage.content);
  const changed = changedFiles(first, second);

  if (Array.isReadonlyArrayNonEmpty(changed)) {
    return yield* ContentNotReproducible.make({
      message: `A second run of the Generator saved ${changed.length} files of Content/ otherwise than the first (ADR 0034): ${Array.join(changed, ', ')}`,
    });
  }
});

/**
 * `generate`: runs the Generator, which writes the stage's content.
 */
export const generateCommand = Command.make(
  'generate',
  {
    only: Flag.String('only').pipe(
      Flag.withSchema(GeneratorSteps),
      Flag.optional,
      Flag.withMetavar('Step,Step'),
      Flag.withDescription('Run only these steps of the Generator, by name and joined by commas: ShowCollection, Textures, Materials, Meshes, Crowd, Map or a step a package registers'),
    ),
    twice: Flag.Boolean('twice').pipe(Flag.withDefault(false), Flag.withDescription('Run the Generator a second time and fail, naming each file, where the second run saves any file of Content/ otherwise than the first')),
  },
  generate,
).pipe(Command.withDescription("Run the Generator headless: it writes the stage's meshes, materials and map into Content/, and passes on the run's result file"), Command.provide(Digest.layerWebCrypto));
