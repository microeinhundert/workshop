import { Array, Option, pipe, String } from 'effect';

import { withoutDumpLines } from '#src/shared/model/shader-dump.ts';

/**
 * What the engine writes into its log where global shaders do not compile
 * (`ProcessCompiledGlobalShaders`, `ShaderCompilerEditor.cpp`): their count and platform,
 * and below them every error in the compiler's own words, up to the log's next line.
 */
const GLOBAL_SHADER_ERRORS = /errors encountered compiling global shaders for platform \w+:\n(?<errors>[\s\S]*?)(?=\n\[\d{4}\.\d{2}\.\d{2}-|$)/u;

/**
 * The errors of the global shaders a run's log tells of, in the compiler's own words, each with its file, line and
 * column; none where every shader compiled, or the run ended for another reason.
 */
export const shaderErrorsOf = (log: string) => {
  return pipe(String.match(log, GLOBAL_SHADER_ERRORS), Option.flatMap(Array.get(1)), Option.map(withoutDumpLines));
};
