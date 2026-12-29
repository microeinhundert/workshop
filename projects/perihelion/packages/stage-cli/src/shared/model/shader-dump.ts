import { Array, Function, Predicate, String } from 'effect';

/**
 * Whether a line names the folder the engine dumped a shader's source to, which is no error.
 */
const isDumpLine = String.startsWith('Shader debug info dumped to: ');

/**
 * The compiler's errors as the engine logs them, without the lines that name the
 * folders of the shaders' dumped sources and without the empty lines around them.
 */
export const withoutDumpLines = Function.flow(String.split('\n'), Array.filter(Predicate.not(isDumpLine)), Array.join('\n'), String.trim);
