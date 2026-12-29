import { Array, Function, HashMap, Match, Option, pipe, Tuple } from 'effect';

import { type SourceText, tokenAt, tokenBefore } from '#src/features/sources/model/source-text.ts';

/**
 * What the tokens between two brackets are: the declarations of a file, the members of a struct, the parameters of a
 * function, the statements of a body, or anything else, as an index or the values of an array.
 */
export type ShaderScope = 'body' | 'file' | 'other' | 'parameters' | 'struct';

/**
 * Where a token of a shader stands.
 */
export interface TokenPlace {
  /**
   * The index of the brace that closes the function around it, past the last token of all where none is around it.
   */
  readonly bodyEnd: number;
  /**
   * The index of the innermost bracket open around it, -1 where none is.
   */
  readonly opener: number;
  readonly scope: ShaderScope;
}

/**
 * What is open at a place of the code, the innermost bracket first.
 */
interface OpenScope extends TokenPlace {
  /**
   * Whether the statement under way declares a struct.
   */
  readonly isStruct: boolean;
  readonly outer: Option.Option<OpenScope>;
}

/**
 * The scope a brace opens: the values of an array after an `=`, else what the declaration before it makes of it.
 */
const braceScope = ({ isStruct, scope }: OpenScope, before: string): ShaderScope => {
  if (before === '=' || !Array.contains(['body', 'file'], scope)) {
    return 'other';
  }

  if (isStruct) {
    return 'struct';
  }

  return 'body';
};

/**
 * The scope a round bracket opens: the parameters of a function where
 * declarations stand, and more of the same elsewhere, as the head of a `for`.
 */
const roundScope = ({ scope }: OpenScope): ShaderScope => {
  if (scope !== 'file') {
    return scope;
  }

  return 'parameters';
};

/**
 * The scope the bracket at an index opens.
 */
const scopeInside = (source: SourceText, index: number, outer: OpenScope): ShaderScope => {
  return Match.value(tokenAt(source, index).text).pipe(
    Match.when('(', () => {
      return roundScope(outer);
    }),
    Match.when('{', () => {
      return braceScope(outer, tokenBefore(source, index).text);
    }),
    Match.orElse(Function.constant<ShaderScope>('other')),
  );
};

/**
 * What is open inside the bracket at an index.
 */
const inside = (source: SourceText, index: number, outer: OpenScope): OpenScope => {
  const scope = scopeInside(source, index, outer);

  const functionEnd = pipe(
    HashMap.get(source.closes, index),
    Option.filter(() => {
      return scope === 'body' && outer.scope === 'file';
    }),
  );

  return {
    bodyEnd: Option.getOrElse(functionEnd, Function.constant(outer.bodyEnd)),
    isStruct: false,
    opener: index,
    outer: Option.some(outer),
    scope,
  };
};

/**
 * What is open after a token that is no bracket: `struct` says what
 * the next brace holds, and the end of a statement takes it back.
 */
const afterToken = (open: OpenScope, text: string): OpenScope => {
  if (text !== ';' && text !== 'struct') {
    return open;
  }

  return {
    ...open,
    isStruct: text === 'struct',
  };
};

/**
 * Where each token of an HLSL text stands, in their order: a file starts with declarations and a material's text with
 * the statements of a body. A bracket stands in the scope around it.
 */
export const tokenPlaces = (source: SourceText, first: ShaderScope): readonly TokenPlace[] => {
  const start: OpenScope = {
    bodyEnd: Array.length(source.code),
    isStruct: false,
    opener: -1,
    outer: Option.none(),
    scope: first,
  };

  const [, places] = Array.mapAccum(source.code, start, (open, { text }, index) => {
    if (Array.contains(['(', '[', '{'], text)) {
      return Tuple.make(inside(source, index, open), open);
    }

    if (Array.contains([')', ']', '}'], text)) {
      const outer = Option.getOrElse(open.outer, Function.constant(open));

      return Tuple.make(outer, outer);
    }

    return Tuple.make(afterToken(open, text), open);
  });

  return places;
};
