import { String } from 'effect';

import { isShader } from '#src/features/sources/model/hlsl-texts.ts';

/**
 * The directive of a line that includes a file.
 */
const INCLUDE = /^([\t ]*#[\t ]*)include\b/gmu;

/**
 * The directive of a line that includes a shader.
 */
const SHADER_INCLUDE = /^([\t ]*#[\t ]*)include(?=[\t ]*"[^"\n]+\.us[fh]")/gmu;

/**
 * The directive of a line {@link withVeiledIncludes} wrote. clang-format knows none of the name, so it lets the
 * line stand; the name is as long as the one it stands in for, so that a comment after it is aligned as it will be.
 */
const VEILED = /^([\t ]*#[\t ]*)shaders\b/gmu;

/**
 * A source's text with every include of a shader, and those of shaders in the C++,
 * written as another directive: clang-format sorts includes by their names, while HLSL
 * may need what a file above declares. {@link withoutIncludeVeils} turns them back.
 */
export const withVeiledIncludes = (file: string, text: string) => {
  return String.replaceAll(text, isShader(file) ? INCLUDE : SHADER_INCLUDE, '$1shaders');
};

/**
 * A source's text with the directives of {@link withVeiledIncludes} turned back into includes.
 */
export const withoutIncludeVeils = (text: string) => {
  return String.replaceAll(text, VEILED, '$1include');
};
