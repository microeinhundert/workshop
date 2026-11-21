import { Array, Function, HashMap, Option, Record, Result } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { expandedAliasBody, initialResolution, readIn, type ResolvedType, substitutedType, type Substitutions, type TypeResolution } from './alias-expansion.ts';
import type { TypeEnvironment } from './type-environment.ts';
import { isBuiltIn, isTransparentWrapper, typeArgument, typeReferenceName, unwrapTransparentType } from './type-references.ts';

/**
 * Escape hatch a dictionary value type contains: a top type, the broad `object` type, an empty object type, or a union with one of them.
 */
export type UnsafeValue = 'any' | 'empty-object' | 'object' | 'union' | 'unknown';

/**
 * Value type of a dictionary, with the type parameter bindings it is read under.
 */
interface DictionaryValue {
  readonly substitutions: Substitutions;
  readonly type: ESTree.TSType;
}

/**
 * Whether a type is `never`.
 */
const isNeverType = (type: ESTree.TSType): boolean => {
  return unwrapTransparentType(type).type === 'TSNeverKeyword';
};

/**
 * Whether a member admits no value, like the optional `never` property of a brand marker.
 */
const isEffectivelyEmptyMember = (member: ESTree.TSSignature): boolean => {
  return (
    member.type === 'TSPropertySignature' &&
    member.optional &&
    Option.exists(Option.fromNullishOr(member.typeAnnotation), (annotation) => {
      return isNeverType(annotation.typeAnnotation);
    })
  );
};

/**
 * Whether a single interface declaration without heritage declares only members that admit no value.
 */
const isEffectivelyEmptyInterface = (declarations: Array.NonEmptyReadonlyArray<ESTree.TSInterfaceDeclaration>): boolean => {
  if (declarations.length !== 1) {
    return false;
  }

  const [declaration] = declarations;

  return Array.isReadonlyArrayEmpty(declaration.extends) && Array.every(declaration.body.body, isEffectivelyEmptyMember);
};

/**
 * Escape hatch a keyword or type literal is by itself.
 */
const unsafeLiteralValue = (type: ESTree.TSType): Option.Option<UnsafeValue> => {
  if (type.type === 'TSUnknownKeyword') {
    return Option.some('unknown');
  }

  if (type.type === 'TSAnyKeyword') {
    return Option.some('any');
  }

  if (type.type === 'TSObjectKeyword') {
    return Option.some('object');
  }

  if (type.type === 'TSTypeLiteral' && Array.every(type.members, isEffectivelyEmptyMember)) {
    return Option.some('empty-object');
  }

  return Option.none();
};

/**
 * Escape hatch a union is when any of its members is unsafe.
 */
const unsafeUnionValue = (memberValues: readonly Option.Option<UnsafeValue>[]): Option.Option<UnsafeValue> => {
  if (!Array.some(memberValues, Option.isSome)) {
    return Option.none();
  }

  return Option.some('union');
};

/**
 * Escape hatch an intersection is: `any` when any member is `any`, otherwise the first member's when every member is unsafe.
 */
const unsafeIntersectionValue = (memberValues: readonly Option.Option<UnsafeValue>[]): Option.Option<UnsafeValue> => {
  if (
    Array.some(memberValues, (value) => {
      return Option.contains(value, 'any');
    })
  ) {
    return Option.some('any');
  }

  if (!Array.every(memberValues, Option.isSome)) {
    return Option.none();
  }

  return Option.flatten(Array.head(memberValues));
};

/**
 * Escape hatch an interface declares, which only an effectively empty interface does.
 */
const unsafeInterfaceValue = (declarations: Array.NonEmptyReadonlyArray<ESTree.TSInterfaceDeclaration>): Option.Option<UnsafeValue> => {
  if (!isEffectivelyEmptyInterface(declarations)) {
    return Option.none();
  }

  return Option.some('empty-object');
};

/**
 * Where a value type reference leads: the type it stands for, or, failing that, the escape hatch it settles on.
 * Transparent wrappers, bound type parameters and aliases lead on; interfaces settle.
 */
const namedUnsafeReferenceStep = (reference: ESTree.TSTypeReference, name: string, resolution: TypeResolution): Result.Result<ResolvedType, Option.Option<UnsafeValue>> => {
  if (isTransparentWrapper(name, reference, resolution.environment)) {
    return Result.fromOption(readIn(resolution, typeArgument(reference, 0)), Option.none);
  }

  if (HashMap.has(resolution.substitutions, name)) {
    return Result.fromOption(readIn(resolution, substitutedType(resolution.substitutions, name)), Option.none);
  }

  const interfaces = Record.get(resolution.environment.interfaces, name);

  if (Option.isSome(interfaces)) {
    return Result.fail(unsafeInterfaceValue(interfaces.value));
  }

  return Result.fromOption(expandedAliasBody(reference, name, resolution), Option.none);
};

/**
 * Where a value type reference leads; a qualified name settles on no escape hatch.
 */
const unsafeReferenceStep = (reference: ESTree.TSTypeReference, resolution: TypeResolution): Result.Result<ResolvedType, Option.Option<UnsafeValue>> => {
  return Option.match(typeReferenceName(reference), {
    onNone: () => {
      return Result.fail(Option.none());
    },
    onSome: (name) => {
      return namedUnsafeReferenceStep(reference, name, resolution);
    },
  });
};

/**
 * Escape hatch a value type directly is, if any.
 */
const unsafeDirectValue = (type: ESTree.TSType, resolution: TypeResolution): Option.Option<UnsafeValue> => {
  const unwrapped = unwrapTransparentType(type);

  /**
   * Escape hatch a union or intersection member is.
   */
  const memberValue = (member: ESTree.TSType) => {
    return unsafeDirectValue(member, resolution);
  };

  if (unwrapped.type === 'TSUnionType') {
    return unsafeUnionValue(Array.map(unwrapped.types, memberValue));
  }

  if (unwrapped.type === 'TSIntersectionType') {
    return unsafeIntersectionValue(Array.map(unwrapped.types, memberValue));
  }

  if (unwrapped.type !== 'TSTypeReference') {
    return unsafeLiteralValue(unwrapped);
  }

  return Result.match(unsafeReferenceStep(unwrapped, resolution), {
    onFailure: Function.identity,
    onSuccess: (next) => {
      return unsafeDirectValue(next.type, next.resolution);
    },
  });
};

/**
 * Value type a dictionary declares, read with its type parameter bindings.
 */
const dictionaryValue = (substitutions: Substitutions, type: ESTree.TSType): DictionaryValue => {
  return {
    substitutions,
    type,
  };
};

/**
 * Value types of the dictionary a type literal declares through its index signatures.
 */
const indexSignatureValues = (literal: ESTree.TSTypeLiteral, substitutions: Substitutions): readonly DictionaryValue[] => {
  return Array.flatMap(literal.members, (member) => {
    if (member.type !== 'TSIndexSignature') {
      return [];
    }

    return [dictionaryValue(substitutions, member.typeAnnotation.typeAnnotation)];
  });
};

/**
 * Where a dictionary type reference leads: the type it stands for, or, failing that, the value types it settles on.
 * Bound type parameters, transparent wrappers, `Pick`, `Omit` and aliases lead on; `Record` settles on its value type.
 */
const namedDictionaryReferenceStep = (reference: ESTree.TSTypeReference, name: string, resolution: TypeResolution): Result.Result<ResolvedType, readonly DictionaryValue[]> => {
  const { environment, substitutions } = resolution;

  if (HashMap.has(substitutions, name)) {
    return Result.fromOption(readIn(resolution, substitutedType(substitutions, name)), Array.empty);
  }

  if (isTransparentWrapper(name, reference, environment) || ((name === 'Pick' || name === 'Omit') && isBuiltIn(name, reference, environment))) {
    return Result.fromOption(readIn(resolution, typeArgument(reference, 0)), Array.empty);
  }

  if (name === 'Record' && isBuiltIn(name, reference, environment)) {
    return Result.fail(
      Array.map(Option.toArray(typeArgument(reference, 1)), (type) => {
        return dictionaryValue(substitutions, type);
      }),
    );
  }

  return Result.fromOption(expandedAliasBody(reference, name, resolution), Array.empty);
};

/**
 * Where a dictionary type reference leads; a qualified name settles on no value types.
 */
const dictionaryReferenceStep = (reference: ESTree.TSTypeReference, resolution: TypeResolution): Result.Result<ResolvedType, readonly DictionaryValue[]> => {
  return Option.match(typeReferenceName(reference), {
    onNone: () => {
      return Result.fail([]);
    },
    onSome: (name) => {
      return namedDictionaryReferenceStep(reference, name, resolution);
    },
  });
};

/**
 * Value types of the dictionary a type describes, empty when it is not a dictionary.
 */
const dictionaryValueTypes = (type: ESTree.TSType, resolution: TypeResolution): readonly DictionaryValue[] => {
  const unwrapped = unwrapTransparentType(type);

  if (unwrapped.type === 'TSTypeLiteral') {
    return indexSignatureValues(unwrapped, resolution.substitutions);
  }

  if (unwrapped.type === 'TSMappedType') {
    return Array.map(Option.toArray(Option.fromNullOr(unwrapped.typeAnnotation)), (value) => {
      return dictionaryValue(resolution.substitutions, value);
    });
  }

  if (unwrapped.type !== 'TSTypeReference') {
    return [];
  }

  return Result.match(dictionaryReferenceStep(unwrapped, resolution), {
    onFailure: Function.identity,
    onSuccess: (next) => {
      return dictionaryValueTypes(next.type, next.resolution);
    },
  });
};

/**
 * Escape hatch a dictionary value type contains, if any.
 */
export const classifyUnsafeDictionaryValue = (valueType: ESTree.TSType, environment: TypeEnvironment): Option.Option<UnsafeValue> => {
  return unsafeDirectValue(valueType, initialResolution(environment));
};

/**
 * Escape hatch the first unsafe value type of the dictionary a type describes contains, if any.
 */
export const classifyUnsafeDictionary = (type: ESTree.TSType, environment: TypeEnvironment): Option.Option<UnsafeValue> => {
  return Array.findFirst(dictionaryValueTypes(type, initialResolution(environment)), (value) => {
    return unsafeDirectValue(value.type, initialResolution(environment, value.substitutions));
  });
};
