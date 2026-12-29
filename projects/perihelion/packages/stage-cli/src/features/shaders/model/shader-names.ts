import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, HashMap, Option, pipe, Tuple } from 'effect';

import type { ShaderScope, TokenPlace } from '#src/features/shaders/model/shader-scopes.ts';
import { type SourceText, tokenAt, tokenBefore } from '#src/features/sources/model/source-text.ts';
import type { SourceToken } from '#src/features/sources/model/source-tokens.ts';

/**
 * What a declared name names. A constant is whatever a file declares
 * outside its functions and structs, a parameter of the shader included.
 */
type NameRole = 'constant' | 'field' | 'function' | 'local' | 'parameter' | 'struct';

/**
 * A name an HLSL text declares.
 */
export interface DeclaredName {
  /**
   * The index of its token in the code.
   */
  readonly index: number;
  /**
   * The words before its type, in their order: `static`, `const`, `inout`.
   */
  readonly qualifiers: readonly SourceToken[];
  readonly role: NameRole;
  readonly token: SourceToken;
  /**
   * The first word of its type, `struct` for a struct.
   */
  readonly type: string;
}

/**
 * The words that stand before a type.
 */
const QUALIFIERS = ['centroid', 'column_major', 'const', 'globallycoherent', 'groupshared', 'in', 'inline', 'inout', 'line', 'linear', 'nointerpolation', 'noperspective', 'out', 'point', 'precise', 'row_major', 'static', 'triangle', 'uniform'];

/**
 * The words that neither name a type nor are declared by one: those of a
 * statement, and of a buffer, whose members take the place of its name.
 */
const OTHER_WORDS = ['break', 'case', 'cbuffer', 'continue', 'default', 'discard', 'do', 'else', 'for', 'if', 'return', 'switch', 'tbuffer', 'while'];

/**
 * A macro alone before a statement, as the engine's `UNROLL`.
 */
export const LONE_MACRO = /^[A-Z][A-Z\d_]*$/u;

/**
 * Whether a token may be a type or a name: a word, and none of the language's that stand beside one.
 */
const mayDeclare = ({ kind, text }: SourceToken) => {
  return kind === 'word' && !Array.contains([...QUALIFIERS, ...OTHER_WORDS], text);
};

/**
 * The index of the first token of the type that ends right before an index, none where no type does: a word that is
 * none of the language's own, or a template with its arguments (`StructuredBuffer<uint2>`).
 */
const typeBefore = (source: SourceText, index: number): Option.Option<number> => {
  const before = tokenBefore(source, index);

  if (before.text !== '>') {
    return Option.liftPredicate(index - 1, () => {
      return mayDeclare(before) && !LONE_MACRO.test(before.text);
    });
  }

  return pipe(
    HashMap.findFirst(source.angles, (close) => {
      return close === index - 1;
    }),
    Option.map(([open]) => {
      return open - 1;
    }),
  );
};

/**
 * The qualifiers that end right before an index, in their order.
 */
const qualifiersBefore = (source: SourceText, from: number): readonly SourceToken[] => {
  return pipe(
    Array.unfold(from, (index) => {
      return pipe(
        Option.liftPredicate(tokenBefore(source, index), ({ text }) => {
          return Array.contains(QUALIFIERS, text);
        }),
        Option.map((token) => {
          return Tuple.make(token, index - 1);
        }),
      );
    }),
    Array.reverse,
  );
};

/**
 * What a name declared in each scope names, functions and structs aside.
 */
const SCOPE_ROLES = LookupTable.make<ShaderScope, Option.Option<NameRole>>({
  body: Option.some('local'),
  file: Option.some('constant'),
  other: Option.none(),
  parameters: Option.some('parameter'),
  struct: Option.some('field'),
});

/**
 * What the name at an index names, by where it stands and whether a bracket follows it; none where nothing is declared.
 */
const roleOf = (source: SourceText, index: number, { scope }: TokenPlace): Option.Option<NameRole> => {
  const isFunction = tokenAt(source, index + 1).text === '(' && Array.contains(['file', 'struct'], scope);

  if (isFunction) {
    return Option.some('function');
  }

  return Option.orElse(
    Option.liftPredicate<NameRole>('struct', () => {
      return tokenBefore(source, index).text === 'struct';
    }),
    () => {
      return SCOPE_ROLES.get(scope);
    },
  );
};

/**
 * The name declared at an index, none where the token there is none: in HLSL a word right after a type is one.
 */
const nameAt = (source: SourceText, index: number, place: TokenPlace): Option.Option<DeclaredName> => {
  const token = tokenAt(source, index);

  if (!mayDeclare(token)) {
    return Option.none();
  }

  return pipe(
    Option.all([typeBefore(source, index), roleOf(source, index, place)]),
    Option.map(([start, role]): DeclaredName => {
      return {
        index,
        qualifiers: qualifiersBefore(source, start),
        role,
        token,
        type: tokenAt(source, start).text,
      };
    }),
  );
};

/**
 * The names an HLSL text declares, in their order.
 */
export const declaredNames = (source: SourceText, places: readonly TokenPlace[]): readonly DeclaredName[] => {
  return Array.getSomes(
    Array.map(places, (place, index) => {
      return nameAt(source, index, place);
    }),
  );
};

/**
 * Whether a name is seen by whatever includes the file that declares it.
 */
export const isGlobal = ({ role }: DeclaredName) => {
  return Array.contains(['constant', 'function', 'struct'], role);
};
