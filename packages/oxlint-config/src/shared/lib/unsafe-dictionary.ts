import { Array, Function, HashMap, Match, Option, pipe, Predicate, Record, Result } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { expandedAliasBody, initialResolution, readIn, type ResolvedType, substitutedType, type Substitutions, type TypeResolution } from './alias-expansion.ts';
import { globalReferences, packageReferences, referencePath, typeReferences } from './references.ts';
import type { TypeEnvironment } from './type-environment.ts';
import { isBuiltIn, isTransparentWrapper, typeArgument, typeReferenceName, unwrapTransparentType } from './type-references.ts';

/**
 * Escape hatch a dictionary value type contains: a top type, the broad `object` type, an empty object type, or a union
 * with one of them.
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
  return Match.value(member).pipe(
    Match.discriminator('type')('TSPropertySignature', ({ optional, typeAnnotation }) => {
      return (
        optional &&
        Option.exists(Option.fromNullishOr(typeAnnotation), (annotation) => {
          return isNeverType(annotation.typeAnnotation);
        })
      );
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a single interface declaration without heritage declares only members that admit no value.
 */
const isEffectivelyEmptyInterface = (declarations: readonly [ESTree.TSInterfaceDeclaration, ...ESTree.TSInterfaceDeclaration[]]): boolean => {
  if (!Predicate.isTupleOf(declarations, 1)) {
    return false;
  }

  const [declaration] = declarations;

  return Array.isReadonlyArrayEmpty(declaration.extends) && Array.every(declaration.body.body, isEffectivelyEmptyMember);
};

/**
 * Escape hatch a type literal is: an empty object type when none of its members admits a value.
 */
const unsafeTypeLiteralValue = (literal: ESTree.TSTypeLiteral): Option.Option<UnsafeValue> => {
  if (!Array.every(literal.members, isEffectivelyEmptyMember)) {
    return Option.none();
  }

  return Option.some('empty-object');
};

/**
 * Escape hatch a keyword or type literal is by itself.
 */
const unsafeLiteralValue = (type: ESTree.TSType): Option.Option<UnsafeValue> => {
  return Match.value(type).pipe(
    Match.discriminators('type')({
      TSAnyKeyword: Function.constant(Option.some<UnsafeValue>('any')),
      TSObjectKeyword: Function.constant(Option.some<UnsafeValue>('object')),
      TSTypeLiteral: unsafeTypeLiteralValue,
      TSUnknownKeyword: Function.constant(Option.some<UnsafeValue>('unknown')),
    }),
    Match.orElse(() => {
      return Option.none<UnsafeValue>();
    }),
  );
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
 * Escape hatch an intersection is: `any` when any member is `any`, otherwise the first member's when every member is
 * unsafe.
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
const unsafeInterfaceValue = (declarations: readonly [ESTree.TSInterfaceDeclaration, ...ESTree.TSInterfaceDeclaration[]]): Option.Option<UnsafeValue> => {
  if (!isEffectivelyEmptyInterface(declarations)) {
    return Option.none();
  }

  return Option.some('empty-object');
};

/**
 * Where a value type reference leads: the type it stands for, or, failing that, the escape hatch it settles on.
 * Transparent wrappers, bound type parameters and aliases lead on; interfaces settle.
 */
const requireNamedUnsafeReferenceStep = (reference: ESTree.TSTypeReference, name: string, resolution: TypeResolution): Result.Result<ResolvedType, Option.Option<UnsafeValue>> => {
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
const requireUnsafeReferenceStep = (reference: ESTree.TSTypeReference, resolution: TypeResolution): Result.Result<ResolvedType, Option.Option<UnsafeValue>> => {
  return Option.match(typeReferenceName(reference), {
    onNone: () => {
      return Result.fail(Option.none());
    },
    onSome: (name) => {
      return requireNamedUnsafeReferenceStep(reference, name, resolution);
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

  return Match.value(unwrapped).pipe(
    Match.discriminators('type')({
      TSIntersectionType: (intersection) => {
        return unsafeIntersectionValue(Array.map(intersection.types, memberValue));
      },
      TSTypeReference: (reference) => {
        return Result.match(requireUnsafeReferenceStep(reference, resolution), {
          onFailure: Function.identity,
          onSuccess: (next) => {
            return unsafeDirectValue(next.type, next.resolution);
          },
        });
      },
      TSUnionType: (union) => {
        return unsafeUnionValue(Array.map(union.types, memberValue));
      },
    }),
    Match.orElse(unsafeLiteralValue),
  );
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
    return Match.value(member).pipe(
      Match.discriminator('type')('TSIndexSignature', (signature) => {
        return [dictionaryValue(substitutions, signature.typeAnnotation.typeAnnotation)];
      }),
      Match.orElse(Function.constant([])),
    );
  });
};

/**
 * Value type a `Record` reference declares, read with its type parameter bindings: its second type argument.
 */
const recordValues = (reference: ESTree.TSTypeReference, substitutions: Substitutions): readonly DictionaryValue[] => {
  return pipe(
    typeArgument(reference, 1),
    Option.toArray,
    Array.map((type) => {
      return dictionaryValue(substitutions, type);
    }),
  );
};

/**
 * Where a dictionary type reference leads: the type it stands for, or, failing that, the value types it settles on.
 * Bound type parameters, transparent wrappers, `Pick`, `Omit` and aliases lead on; `Record` settles on its value type.
 */
const requireNamedDictionaryReferenceStep = (reference: ESTree.TSTypeReference, name: string, resolution: TypeResolution): Result.Result<ResolvedType, readonly DictionaryValue[]> => {
  const { environment, substitutions } = resolution;

  if (HashMap.has(substitutions, name)) {
    return Result.fromOption(readIn(resolution, substitutedType(substitutions, name)), Array.empty);
  }

  if (isTransparentWrapper(name, reference, environment) || ((name === 'Pick' || name === 'Omit') && isBuiltIn(name, reference, environment))) {
    return Result.fromOption(readIn(resolution, typeArgument(reference, 0)), Array.empty);
  }

  if (name === 'Record' && isBuiltIn(name, reference, environment)) {
    return Result.fail(recordValues(reference, substitutions));
  }

  return Result.fromOption(expandedAliasBody(reference, name, resolution), Array.empty);
};

/**
 * Whether a type name reads the given path through the `effect` package.
 */
const isEffectType = (environment: TypeEnvironment, typeName: ESTree.TSTypeName, path: string): boolean => {
  return Option.exists(referencePath(typeReferences(packageReferences(environment.sourceCode, 'effect')), typeName), (resolved) => {
    return resolved === path;
  });
};

/**
 * Whether a type name is the global `Record` read through a global object (`globalThis.Record`).
 */
const isGlobalRecordMember = (environment: TypeEnvironment, typeName: ESTree.TSTypeName): boolean => {
  return (
    typeName.type === 'TSQualifiedName' &&
    Option.exists(referencePath(typeReferences(globalReferences(environment.sourceCode)), typeName), (resolved) => {
      return resolved === 'Record';
    })
  );
};

/**
 * Whether a type reference is a dictionary of the `Record` shape that no local name decides: the global `Record` read
 * through a global object (`globalThis.Record`), or the `ReadonlyRecord` of the `effect` `Record` module, imported as
 * `Record.ReadonlyRecord` or by name (`import type { ReadonlyRecord } from 'effect/Record'`).
 */
const isQualifiedRecord = (reference: ESTree.TSTypeReference, environment: TypeEnvironment): boolean => {
  return isGlobalRecordMember(environment, reference.typeName) || isEffectType(environment, reference.typeName, 'Record.ReadonlyRecord');
};

/**
 * Where a dictionary type reference leads; a qualified name settles on the value type of a `Record` it names, and on no
 * value types otherwise.
 */
const requireDictionaryReferenceStep = (reference: ESTree.TSTypeReference, resolution: TypeResolution): Result.Result<ResolvedType, readonly DictionaryValue[]> => {
  if (isQualifiedRecord(reference, resolution.environment)) {
    return Result.fail(recordValues(reference, resolution.substitutions));
  }

  return Option.match(typeReferenceName(reference), {
    onNone: () => {
      return Result.fail([]);
    },
    onSome: (name) => {
      return requireNamedDictionaryReferenceStep(reference, name, resolution);
    },
  });
};

/**
 * Value type of the dictionary a mapped type declares, none when it leaves the value type out.
 */
const mappedValues = (mapped: ESTree.TSMappedType, substitutions: Substitutions): readonly DictionaryValue[] => {
  return pipe(
    mapped.typeAnnotation,
    Option.fromNullOr,
    Option.toArray,
    Array.map((value) => {
      return dictionaryValue(substitutions, value);
    }),
  );
};

/**
 * Value types of the dictionary a type describes, empty when it is not a dictionary.
 */
const dictionaryValueTypes = (type: ESTree.TSType, resolution: TypeResolution): readonly DictionaryValue[] => {
  const unwrapped = unwrapTransparentType(type);

  return Match.value(unwrapped).pipe(
    Match.discriminators('type')({
      TSMappedType: (mapped) => {
        return mappedValues(mapped, resolution.substitutions);
      },
      TSTypeLiteral: (literal) => {
        return indexSignatureValues(literal, resolution.substitutions);
      },
      TSTypeReference: (reference) => {
        return Result.match(requireDictionaryReferenceStep(reference, resolution), {
          onFailure: Function.identity,
          onSuccess: (next) => {
            return dictionaryValueTypes(next.type, next.resolution);
          },
        });
      },
    }),
    Match.orElse(Function.constant([])),
  );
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
