import type { SourceToken } from '#src/features/sources/model/source-tokens.ts';

/**
 * The rules the HLSL of the stage keeps, each by the name a finding carries.
 */
type ShaderRule =
  | 'block-spacing'
  | 'boolean-name'
  | 'braces'
  | 'cast'
  | 'constant'
  | 'description'
  | 'else'
  | 'guard'
  | 'include'
  | 'increment'
  | 'literal'
  | 'local-const'
  | 'name'
  | 'nested-conditional'
  | 'one-declaration'
  | 'parameter'
  | 'prefix'
  | 'raw-text'
  | 'sampler-name'
  | 'word';

/**
 * What a rule finds wrong with an HLSL text, and what to write instead.
 */
export interface ShaderFault {
  readonly message: string;
  readonly rule: ShaderRule;
  /**
   * The token it is reported at.
   */
  readonly token: SourceToken;
}

/**
 * A fault at its place in a file of the stage.
 */
export interface ShaderFinding {
  readonly file: string;
  /**
   * The line it is reported at, counted from 1.
   */
  readonly line: number;
  readonly message: string;
  readonly rule: ShaderRule;
}
