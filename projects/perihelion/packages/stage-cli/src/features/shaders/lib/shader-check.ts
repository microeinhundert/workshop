import { Array, Console, Effect } from 'effect';

import { ShaderFindingsReported } from '#src/features/shaders/model/shader-failures.ts';
import type { ShaderFinding } from '#src/features/shaders/model/shader-finding.ts';
import { shaderFindings } from '#src/features/shaders/model/shader-findings.ts';
import { readSources } from '#src/features/sources/lib/source-files.ts';
import { type HlslText, hlslTexts, isShader } from '#src/features/sources/model/hlsl-texts.ts';
import { counted } from '#src/shared/model/counted.ts';

/**
 * The files some HLSL, or some findings about it, stand in, each once.
 */
const filesOf = (found: readonly (HlslText | ShaderFinding)[]): readonly string[] => {
  return Array.dedupe(
    Array.map(found, ({ file }) => {
      return file;
    }),
  );
};

/**
 * How much HLSL a check read: the shaders, and the C++ files that hold some.
 */
const readSoMuch = (texts: readonly HlslText[]) => {
  const files = filesOf(texts);
  const shaders = Array.countBy(files, isShader);

  return `${counted(shaders, 'shader')} and the HLSL of ${counted(Array.length(files) - shaders, 'C++ file')}`;
};

/**
 * Holds the stage's HLSL, the shaders and the texts of the C++ that builds the materials,
 * to the names and forms of `projects/perihelion/docs/conventions/hlsl.md#hlsl`, printing
 * what is wrong; fails with `ShaderFindingsReported` where anything is.
 */
export const checkShaders = Effect.fn('checkShaders')(function* (root: string) {
  const sources = yield* readSources(root);

  const texts = Array.flatMap(sources, ({ file, held }) => {
    return hlslTexts(file, held.text);
  });

  const findings = shaderFindings(texts);

  if (Array.isReadonlyArrayEmpty(findings)) {
    return yield* Console.log(`shaders: nothing wrong in ${readSoMuch(texts)}`);
  }

  yield* Effect.forEach(
    findings,
    ({ file, line, message, rule }) => {
      return Console.log(`${file}:${line} ${rule}: ${message}`);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return yield* ShaderFindingsReported.make({
    count: findings.length,
    message: `shaders: ${counted(findings.length, 'problem')} in ${counted(Array.length(filesOf(findings)), 'file')}, listed above.`,
  });
});
