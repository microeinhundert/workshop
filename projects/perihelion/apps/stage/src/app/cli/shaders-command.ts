import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { checkShaders } from '#src/features/shaders/lib/shader-check.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';

/**
 * Checks the style of the project's HLSL.
 */
const shaders = Effect.fn('shaders')(function* () {
  const { root } = yield* StageProject;

  yield* checkShaders(root);
});

/**
 * `shaders`: holds the names and forms of the project's HLSL to the conventions, printing each problem as
 * `file:line rule: what is wrong and what to write`.
 */
export const shadersCommand = Command.make('shaders', {}, shaders).pipe(
  Command.withDescription('Check the names and forms of the HLSL, in Shaders/ and in the C++ that builds the materials: prefixes and whole words, constants, const locals, numbers, casts, braces, includes and what each file says of itself'),
);
