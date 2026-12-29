import { Array, Function, HashMap, HashSet, Number, Option, pipe, Result, String, Tuple } from 'effect';

import { type DeclaredName, declaredNames, isGlobal } from '#src/features/shaders/model/shader-names.ts';
import { type ShaderScope, type TokenPlace, tokenPlaces } from '#src/features/shaders/model/shader-scopes.ts';
import type { HlslText } from '#src/features/sources/model/hlsl-texts.ts';
import { type SourceText, tokenAt } from '#src/features/sources/model/source-text.ts';
import { type SourceToken, tokensIn } from '#src/features/sources/model/source-tokens.ts';

/**
 * An HLSL text read: its tokens with where each stands, and the names it declares.
 */
export interface ShaderReading {
  /**
   * The name of its file without the folders before it.
   */
  readonly file: string;
  /**
   * Whether other shaders of the stage include it: one that is compiled itself, a `.usf`, is not, nor is a vertex
   * factory, which the engine compiles into each of its passes and whose names are the ones those ask for.
   */
  readonly isIncluded: boolean;
  readonly names: readonly DeclaredName[];
  readonly places: readonly TokenPlace[];
  readonly source: SourceText;
  readonly text: HlslText;
}

/**
 * What the HLSL of the stage holds together, which no text of it shows alone.
 */
export interface ShaderSet {
  /**
   * The words the conditions of the preprocessor read, in the shaders and in the texts of the C++.
   */
  readonly conditions: HashSet.HashSet<string>;
  /**
   * The shader that declares each name an including file sees, by the name.
   */
  readonly declaredIn: HashMap.HashMap<string, string>;
}

/**
 * The scope an HLSL text starts in: declarations in a shader, statements in a text of the C++.
 */
const firstScope = ({ kind }: HlslText): ShaderScope => {
  if (kind !== 'file') {
    return 'body';
  }

  return 'file';
};

/**
 * Reads an HLSL text.
 */
export const shaderReading = (text: HlslText): ShaderReading => {
  const { file, source } = text;
  const places = tokenPlaces(source, firstScope(text));

  return {
    file: Array.lastNonEmpty(String.split(file, '/')),
    isIncluded: String.endsWith(file, '.ush') && !String.endsWith(file, 'VertexFactory.ush'),
    names: declaredNames(source, places),
    places,
    source,
    text,
  };
};

/**
 * Where a token past every other stands.
 */
const OUTSIDE: TokenPlace = {
  bodyEnd: 0,
  opener: -1,
  scope: 'other',
};

/**
 * Where the token at an index stands.
 */
export const placeAt = ({ places }: ShaderReading, index: number): TokenPlace => {
  return Option.getOrElse(Array.get(places, index), Function.constant(OUTSIDE));
};

/**
 * The index after the group in brackets that opens at an index, the index itself where none opens there.
 */
export const afterGroup = ({ closes }: SourceText, index: number): number => {
  return pipe(HashMap.get(closes, index), Option.map(Number.increment), Option.getOrElse(Function.constant(index)));
};

/**
 * The index of the first of some tokens after the one at an index and between the same brackets as it; that of the
 * bracket that closes them where none stands there, or the end of the code.
 */
export const firstBeside = (reading: ShaderReading, index: number, texts: readonly string[]): number => {
  const { source } = reading;
  const { opener } = placeAt(reading, index);
  const end = Option.getOrElse(HashMap.get(source.closes, opener), Function.constant(Array.length(source.code)));

  const found = Array.findFirst(Array.range(index + 1, Number.max(index + 1, end)), (other) => {
    return Array.contains(texts, tokenAt(source, other).text) && placeAt(reading, other).opener === opener;
  });

  return Option.getOrElse(found, Function.constant(end));
};

/**
 * The name a directive defines, as a constant or as a macro with arguments, empty where it defines none.
 */
export const definedName = ({ text }: SourceToken): string => {
  return pipe(String.match(text, /^#\s*define\s+(\w+)/u), Option.flatMap(Array.get(1)), Option.getOrElse(Function.constant('')));
};

/**
 * The words of a directive, without the one that names it.
 */
export const directiveWords = ({ text }: SourceToken): readonly string[] => {
  return pipe(
    tokensIn(String.slice(text, 1), 'hlsl'),
    Array.drop(1),
    Array.map((token) => {
      return token.text;
    }),
  );
};

/**
 * The names a file declares for whatever includes it, each with the file.
 */
const globalNames = ({ file, isIncluded, names, source }: ShaderReading): readonly (readonly [string, string])[] => {
  if (!isIncluded) {
    return [];
  }

  const declared = Array.filterMap(names, (name) => {
    if (!isGlobal(name)) {
      return Result.failVoid;
    }

    return Result.succeed(Tuple.make(name.token.text, file));
  });

  const defined = Array.map(source.directives, (directive) => {
    return Tuple.make(definedName(directive), file);
  });

  return [...declared, ...defined];
};

/**
 * A directive that compiles the lines below it on a condition.
 */
const CONDITION = /^#\s*(?:if|ifdef|ifndef|elif)\b/u;

/**
 * What the HLSL of the stage holds together.
 */
export const shaderSet = (readings: readonly ShaderReading[]): ShaderSet => {
  const conditions = Array.flatMap(readings, ({ source }) => {
    return Array.filter(source.directives, ({ text }) => {
      return CONDITION.test(text);
    });
  });

  return {
    conditions: HashSet.fromIterable(Array.flatMap(conditions, directiveWords)),
    declaredIn: HashMap.fromIterable(Array.flatMap(readings, globalNames)),
  };
};
