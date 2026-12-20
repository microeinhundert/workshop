import { Effect, type Option, Schema } from 'effect';
import { Command, Flag } from 'effect/cli';

import { runEngine } from '#src/shared/api/engine-process.ts';
import { readEngineResult } from '#src/shared/api/engine-result.ts';
import { builtStage } from '#src/shared/lib/stage-readiness.ts';
import { requireCleanRun } from '#src/shared/model/engine-result.ts';
import { generateRun } from '#src/shared/model/engine-runs.ts';

/**
 * Steps of the Generator by name, joined by commas (`Materials,Map`): the names are registered in C++, so the command
 * line checks only their form.
 */
const GeneratorSteps = Schema.String.check(Schema.isPattern(/^[A-Za-z]\w*(?:,[A-Za-z]\w*)*$/u));

/**
 * Runs the Generator of the built project headless, every step or only those named, and passes on the result file the
 * run wrote, since a run that exits with 0 may still have failed: fails with `EngineRunUnclean` where the engine does
 * not call the run ok or it logged an error.
 */
const generate = Effect.fn('generate')(function* ({ only }: { readonly only: Option.Option<string> }) {
  const { engine, stage } = yield* builtStage;
  const run = generateRun(engine, stage, only);
  const pid = yield* runEngine(run);
  const result = yield* readEngineResult(stage.editorLogs, pid);

  yield* Effect.fromResult(requireCleanRun(run.title, result));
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
  },
  generate,
).pipe(Command.withDescription("Run the Generator headless: it writes the stage's meshes, materials and map into Content/, and passes on the run's result file"));
