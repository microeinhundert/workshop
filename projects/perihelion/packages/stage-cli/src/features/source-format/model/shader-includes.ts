import { String } from 'effect';

/**
 * The directive of a line that includes a shader.
 */
const SHADER_INCLUDE = /^([\t ]*#[\t ]*)include(?=[\t ]*"[^"\n]+\.us[fh]")/gmu;

/**
 * What stands in for the directive: one clang-format knows nothing of, so that it neither moves nor changes it.
 */
const VEILED = 'pragma VeiledInclude';

/**
 * A source's text with the includes of shaders written as another directive: clang-format sorts includes by
 * their names, while a shader may need what one above it declares. {@link withShaderIncludes} turns them back.
 */
export const withVeiledIncludes = (text: string) => {
  return String.replace(text, SHADER_INCLUDE, `$1${VEILED}`);
};

/**
 * A source's text with the directives of {@link withVeiledIncludes} turned back into includes.
 */
export const withShaderIncludes = (text: string) => {
  return String.replaceAll(text, VEILED, 'include');
};
