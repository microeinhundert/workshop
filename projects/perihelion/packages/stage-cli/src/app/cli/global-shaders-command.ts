import { Console, Effect } from 'effect';
import { Command } from 'effect/cli';

import { compileGlobalShaders } from '#src/features/global-shaders/lib/compile-global-shaders.ts';
import { builtStage } from '#src/shared/lib/stage-readiness.ts';
import { counted } from '#src/shared/model/counted.ts';

/**
 * Compiles the project's global shaders and says how many there are.
 */
const globalShaders = Effect.fn('globalShaders')(function* () {
  const { engine, stage } = yield* builtStage;
  const compiled = yield* compileGlobalShaders(engine, stage);

  yield* Console.log(`compiled ${counted(compiled, 'global shader')} for ${engine.platform.title}`);
});

/**
 * `global-shaders`: compiles the global shaders of `Shaders/` as the engine does.
 */
export const globalShadersCommand = Command.make('global-shaders', {}, globalShaders).pipe(
  Command.withDescription("Compile every global shader of Shaders/ for this system with the engine's own compiler, without drawing, and fail with its message, file and line where one does not compile"),
);
