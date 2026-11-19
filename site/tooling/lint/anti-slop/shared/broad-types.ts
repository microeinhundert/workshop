import { Array, HashSet, Option, String } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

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
 * Type inside any number of wrapping parentheses.
 */
const unwrapTypeParentheses = (type: ESTree.TSType): ESTree.TSType => {
  if (type.type !== 'TSParenthesizedType') {
    return type;
  }

  return unwrapTypeParentheses(type.typeAnnotation);
};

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
    if (parameters.length !== 2) {
      return Option.none();
    }

    return Option.all([Array.head(parameters), Array.last(parameters)]);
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

  if (unwrapped.type === 'TSUnionType') {
    return Array.every(unwrapped.types, isBroadRecordKeyType);
  }

  return Option.isSome(referenceArguments(unwrapped, 'PropertyKey'));
};

/**
 * Whether an index signature maps one broad key to a top value.
 */
const isBroadIndexSignature = (member: ESTree.TSSignature): boolean => {
  if (member.type !== 'TSIndexSignature' || member.parameters.length !== 1) {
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
  if (type.type !== 'TSTypeLiteral' || type.members.length !== 1) {
    return false;
  }

  return Option.exists(Array.head(type.members), isBroadIndexSignature);
};

/**
 * Whether a type is an open record of top values: `Record<string, unknown>`, its `Readonly` form or an index signature literal.
 */
const isBroadRecordType = (type: ESTree.TSType): boolean => {
  const unwrapped = unwrapTypeParentheses(type);

  if (Option.isSome(referenceArguments(unwrapped, 'Readonly'))) {
    return Option.exists(readonlyInner(unwrapped), isBroadRecordType);
  }

  if (unwrapped.type === 'TSTypeReference') {
    return Option.exists(recordArguments(unwrapped), ([key, value]) => {
      return isBroadRecordKeyType(key) && isUnknownOrAnyType(value);
    });
  }

  return isBroadIndexSignatureLiteral(unwrapped);
};

/**
 * How a type erases evidence, or none when it keeps some.
 */
export const broadTypeKind = (type: ESTree.TSType): Option.Option<BroadTypeKind> => {
  const unwrapped = unwrapTypeParentheses(type);

  if (HashSet.has(TOP_TYPES, unwrapped.type)) {
    return Option.some('top');
  }

  if (unwrapped.type === 'TSObjectKeyword') {
    return Option.some('object');
  }

  if (isBroadRecordType(unwrapped)) {
    return Option.some('record');
  }

  return Option.none();
};

/**
 * Whether a type is written the same as another one, ignoring whitespace and wrapping parentheses.
 */
export const typesHaveSameSyntax = (sourceText: string, left: ESTree.TSType, right: ESTree.TSType): boolean => {
  /**
   * Source text of a type without whitespace.
   */
  const normalizedText = (type: ESTree.TSType) => {
    const unwrapped = unwrapTypeParentheses(type);

    return String.replaceAll(/\s+/gu, '')(String.slice(unwrapped.start, unwrapped.end)(sourceText));
  };

  return normalizedText(left) === normalizedText(right);
};

/**
 * Whether every value of a type is an object.
 */
export const isDefinitelyObjectType = (type: ESTree.TSType): boolean => {
  const unwrapped = unwrapTypeParentheses(type);

  if (HashSet.has(OBJECT_TYPES, unwrapped.type)) {
    return true;
  }

  if (unwrapped.type === 'TSTypeLiteral') {
    return Array.isReadonlyArrayNonEmpty(unwrapped.members);
  }

  if (unwrapped.type === 'TSIntersectionType') {
    return Array.every(unwrapped.types, isDefinitelyObjectType);
  }

  return unwrapped.type === 'TSTypeOperator' && unwrapped.operator === 'readonly' && isDefinitelyObjectType(unwrapped.typeAnnotation);
};

/**
 * Whether a type is a record narrower than an open record of top values: named members or a concrete value type.
 */
export const isDefinitelyNarrowerRecordType = (type: ESTree.TSType): boolean => {
  const unwrapped = unwrapTypeParentheses(type);

  if (unwrapped.type === 'TSTypeLiteral') {
    return Array.some(unwrapped.members, (member) => {
      return member.type !== 'TSIndexSignature';
    });
  }

  if (Option.isSome(referenceArguments(unwrapped, 'Readonly'))) {
    return Option.exists(readonlyInner(unwrapped), isDefinitelyNarrowerRecordType);
  }

  return Option.exists(recordArguments(unwrapped), ([, value]) => {
    return !isUnknownOrAnyType(value);
  });
};
