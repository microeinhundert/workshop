import { Array, Function, HashSet, Match, Option, Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { TRANSPARENT_WRAPPERS } from './type-alias-resolution.ts';
import { unwrapTypeParentheses } from './type-parentheses.ts';

/**
 * How a broad type erases evidence: as a top type (`unknown`, `any`), as `object`, or as an open record of top values.
 */
export type BroadTypeKind = 'object' | 'record' | 'top';

/**
 * Key types that admit every property name of their kind.
 */
const BROAD_RECORD_KEY_TYPES = HashSet.make('TSNumberKeyword', 'TSStringKeyword', 'TSSymbolKeyword');

/**
 * TypeScript's top types, which accept every value.
 */
const TOP_TYPES = HashSet.make('TSAnyKeyword', 'TSUnknownKeyword');

/**
 * Types whose values are always objects, whatever their members.
 */
const OBJECT_TYPES = HashSet.make('TSArrayType', 'TSConstructorType', 'TSFunctionType', 'TSMappedType', 'TSObjectKeyword', 'TSTupleType');

/**
 * Explicit type arguments of a type when it references the plain type name `name`.
 */
const referenceArguments = (type: ESTree.TSType, name: string): Option.Option<readonly ESTree.TSType[]> => {
  if (type.type !== 'TSTypeReference' || type.typeName.type !== 'Identifier' || type.typeName.name !== name) {
    return Option.none();
  }

  return Option.some(type.typeArguments?.params ?? []);
};

/**
 * Key and value type arguments of a `Record<Key, Value>` reference.
 */
const recordArguments = (type: ESTree.TSType): Option.Option<readonly [key: ESTree.TSType, value: ESTree.TSType]> => {
  return Option.flatMap(referenceArguments(type, 'Record'), (parameters) => {
    if (!Predicate.isTupleOf(parameters, 2)) {
      return Option.none();
    }

    return Option.some(parameters);
  });
};

/**
 * First type argument of a `Readonly<...>` reference.
 */
const readonlyInner = (type: ESTree.TSType): Option.Option<ESTree.TSType> => {
  return Option.flatMap(referenceArguments(type, 'Readonly'), Array.head);
};

/**
 * Whether a type is `unknown` or `any`.
 */
const isUnknownOrAnyType = (type: ESTree.TSType): boolean => {
  return HashSet.has(TOP_TYPES, unwrapTypeParentheses(type).type);
};

/**
 * Whether a record key type admits every property name: `string`, `number`, `symbol`, `PropertyKey` or a union of them.
 */
const isBroadRecordKeyType = (type: ESTree.TSType): boolean => {
  const unwrapped = unwrapTypeParentheses(type);

  if (HashSet.has(BROAD_RECORD_KEY_TYPES, unwrapped.type)) {
    return true;
  }

  return Match.value(unwrapped).pipe(
    Match.discriminator('type')('TSUnionType', (union) => {
      return Array.every(union.types, isBroadRecordKeyType);
    }),
    Match.orElse((other) => {
      return Option.isSome(referenceArguments(other, 'PropertyKey'));
    }),
  );
};

/**
 * Whether an index signature maps one broad key to a top value.
 */
const isBroadIndexSignature = (member: ESTree.TSSignature): boolean => {
  if (member.type !== 'TSIndexSignature' || !Predicate.isTupleOf(member.parameters, 1)) {
    return false;
  }

  const hasBroadKey = Option.exists(Array.head(member.parameters), (parameter) => {
    return isBroadRecordKeyType(parameter.typeAnnotation.typeAnnotation);
  });

  return hasBroadKey && isUnknownOrAnyType(member.typeAnnotation.typeAnnotation);
};

/**
 * Whether a type literal consists of one index signature that maps a broad key to a top value.
 */
const isBroadIndexSignatureLiteral = (type: ESTree.TSType): boolean => {
  if (type.type !== 'TSTypeLiteral' || !Predicate.isTupleOf(type.members, 1)) {
    return false;
  }

  return Option.exists(Array.head(type.members), isBroadIndexSignature);
};

/**
 * Whether a type is an open record of top values: `Record<string, unknown>`, its `Readonly` form or an index signature
 * literal.
 */
const isBroadRecordType = (type: ESTree.TSType): boolean => {
  const unwrapped = unwrapTypeParentheses(type);

  if (Option.isSome(referenceArguments(unwrapped, 'Readonly'))) {
    return Option.exists(readonlyInner(unwrapped), isBroadRecordType);
  }

  return Match.value(unwrapped).pipe(
    Match.discriminator('type')('TSTypeReference', (reference) => {
      return Option.exists(recordArguments(reference), ([key, value]) => {
        return isBroadRecordKeyType(key) && isUnknownOrAnyType(value);
      });
    }),
    Match.orElse(isBroadIndexSignatureLiteral),
  );
};

/**
 * Whether a type is an empty object type, `{}` or `Object`, which admits every value but `null` and `undefined`.
 */
const isEmptyObjectType = (type: ESTree.TSType): boolean => {
  return Match.value(type).pipe(
    Match.discriminator('type')('TSTypeLiteral', (literal) => {
      return Array.isReadonlyArrayEmpty(literal.members);
    }),
    Match.orElse((other) => {
      return Option.exists(referenceArguments(other, 'Object'), Array.isReadonlyArrayEmpty);
    }),
  );
};

/**
 * The first type argument of a built-in transparent wrapper (`Readonly<object>` → `object`), or none.
 */
const wrappedType = (type: ESTree.TSType): Option.Option<ESTree.TSType> => {
  return Array.findFirst(TRANSPARENT_WRAPPERS, (wrapper) => {
    return Option.flatMap(referenceArguments(type, wrapper), Array.head);
  });
};

/**
 * How a type erases evidence, or none when it keeps some: a top type, `object` or an empty object type, or an open
 * record, also inside a transparent wrapper.
 */
export const broadTypeKind = (type: ESTree.TSType): Option.Option<BroadTypeKind> => {
  const unwrapped = unwrapTypeParentheses(type);

  if (HashSet.has(TOP_TYPES, unwrapped.type)) {
    return Option.some('top');
  }

  return Match.value(unwrapped).pipe(
    Match.withReturnType<Option.Option<BroadTypeKind>>(),
    Match.discriminator('type')('TSObjectKeyword', () => {
      return Option.some('object');
    }),
    Match.when(isEmptyObjectType, () => {
      return Option.some('object');
    }),
    Match.when(isBroadRecordType, () => {
      return Option.some('record');
    }),
    Match.orElse((other) => {
      return Option.flatMap(wrappedType(other), broadTypeKind);
    }),
  );
};

/**
 * Whether every value of a type is an object.
 */
export const isDefinitelyObjectType = (type: ESTree.TSType): boolean => {
  const unwrapped = unwrapTypeParentheses(type);

  if (HashSet.has(OBJECT_TYPES, unwrapped.type)) {
    return true;
  }

  return Match.value(unwrapped).pipe(
    Match.discriminator('type')('TSTypeLiteral', (literal) => {
      return Array.isReadonlyArrayNonEmpty(literal.members);
    }),
    Match.discriminator('type')('TSIntersectionType', (intersection) => {
      return Array.every(intersection.types, isDefinitelyObjectType);
    }),
    Match.when(
      {
        operator: 'readonly',
        type: 'TSTypeOperator',
      },
      (readonlyOperator) => {
        return isDefinitelyObjectType(readonlyOperator.typeAnnotation);
      },
    ),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a type is a record narrower than an open record of top values: named members or a concrete value type.
 */
export const isDefinitelyNarrowerRecordType = (type: ESTree.TSType): boolean => {
  const unwrapped = unwrapTypeParentheses(type);

  return Match.value(unwrapped).pipe(
    Match.discriminator('type')('TSTypeLiteral', (literal) => {
      return Array.some(literal.members, (member) => {
        return member.type !== 'TSIndexSignature';
      });
    }),
    Match.orElse((other) => {
      if (Option.isSome(referenceArguments(other, 'Readonly'))) {
        return Option.exists(readonlyInner(other), isDefinitelyNarrowerRecordType);
      }

      return Option.exists(recordArguments(other), ([, value]) => {
        return !isUnknownOrAnyType(value);
      });
    }),
  );
};
