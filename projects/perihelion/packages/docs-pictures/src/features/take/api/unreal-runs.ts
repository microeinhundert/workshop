import { runProcess, ToolFailed, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Option, Path, pipe, Schema } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import type { OpeningRecipe, ShowRecipe, WarningRecipe } from '#src/features/recipes/model/recipe.ts';
import type { ProjectFolders } from '#src/features/take/api/project-folders.ts';
import { captureName, type Sitting } from '#src/features/take/model/sittings.ts';

/**
 * Writes a plan as the text of its file.
 */
const encodePlan = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * Runs a script of the stage to its end, however long it waits for its turn on
 * the engine line, and shows what it prints. Fails where the script does.
 */
const runScript = Effect.fn('runScript')(function* (stage: string, script: string, flags: readonly string[]) {
  const { exitCode } = yield* runProcess(
    ChildProcess.make('npm', ['run', '--silent', script, '--', ...flags], {
      cwd: stage,
      extendEnv: true,
      forceKillAfter: WRITE_GRACE,
      stderr: 'inherit',
      stdin: 'ignore',
      stdout: 'inherit',
    }),
  ).pipe(
    Effect.catchTag(['PlatformError', 'ProcessSignalled'], (error) => {
      return ToolFailed.make({
        message: `${script} did not run to its end (${error.message}); no picture of the docs was changed.`,
        output: '',
      });
    }),
  );

  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* ToolFailed.make({
      message: `${script} ended with exit code ${exitCode}; no picture of the docs was changed.`,
      output: '',
    });
  }
});

/**
 * Takes the pictures of one sitting into the stage's folder of captures.
 */
export const runSitting = Effect.fn('runSitting')(function* ({ stage }: ProjectFolders, { flags, plan }: Sitting) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* fileSystem.makeTempDirectoryScoped();
  const file = path.join(folder, 'plan.json');
  const text = yield* encodePlan(plan);

  yield* fileSystem.writeFileString(file, text);
  yield* runScript(stage, 'unreal:sitting', [`--plan=${file}`, ...flags]);
}, Effect.scoped);

/**
 * The flag that lets a run of one picture settle until its indirect light
 * stands: at the 30 frames of the default the crowd has about half of it.
 */
const SETTLED = '--frames=240';

/**
 * Writes the example Shows into a folder of the picture's own.
 * Answers with the flags of a capture that plays the given one.
 */
const exampleFlags = Effect.fnUntraced(function* (stage: string, score: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const folder = yield* fileSystem.makeTempDirectoryScoped();

  yield* runScript(stage, 'unreal:examples', [folder]);

  return [`--serve=${folder}`, `--score=${score}`];
});

/**
 * Takes the picture of a moment of the Show as it plays by itself, the built-in one or that of an example's Score.
 */
export const captureShow = Effect.fn('captureShow')(function* ({ stage }: ProjectFolders, name: string, { resolution, score, seconds, view }: ShowRecipe) {
  const played = yield* pipe(
    Option.fromUndefinedOr(score),
    Option.map((example) => {
      return exampleFlags(stage, example);
    }),
    Effect.transposeOption,
    Effect.map(Option.getOrElse(Array.empty<string>)),
  );

  yield* runScript(stage, 'unreal:capture', [...played, `--view=${view}`, `--time=${seconds}`, `--resolution=${resolution}`, SETTLED, `--name=${captureName(name)}`]);
}, Effect.scoped);

/**
 * Takes the picture of the flash warning, which stands before the Show and so in no sitting.
 */
export const captureWarning = Effect.fn('captureWarning')(function* ({ stage }: ProjectFolders, name: string, { moment, resolution, seconds, view }: WarningRecipe) {
  yield* runScript(stage, 'unreal:capture', [`--warning=${moment}`, `--view=${view}`, `--time=${seconds}`, `--resolution=${resolution}`, `--name=${captureName(name)}`]);
});

/**
 * Takes the picture of a moment of the Opening, which plays before the Show and so in no sitting.
 */
export const captureOpening = Effect.fn('captureOpening')(function* ({ stage }: ProjectFolders, name: string, { artist, resolution, seconds, view }: OpeningRecipe) {
  yield* runScript(stage, 'unreal:capture', [`--opening=${seconds}`, `--artist=${artist}`, `--view=${view}`, `--resolution=${resolution}`, SETTLED, `--name=${captureName(name)}`]);
});
