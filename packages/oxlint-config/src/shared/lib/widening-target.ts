import { Array, Function, HashMap, HashSet, Match, Option, Result } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { expandAlias, expandedAliasBody, initialResolution, readIn, type ResolvedType, substitutedType, type TypeResolution } from './alias-expansion.ts';
import { visibleTypeAlias } from './type-alias-resolution.ts';
import type { TypeEnvironment } from './type-environment.ts';
import { isBuiltIn, isTransparentWrapper, typeArgument, typeReferenceName, unwrapTransparentType } from './type-references.ts';

/**
 * Broad or anonymous type that discards the evidence of a known value flowing into it.
 */
export type WideningTargetKind = 'anonymous object' | 'generic container' | 'object' | 'open dictionary' | 'unknown';

/**
 * Key types that admit every property name of their kind.
 */
const BROAD_KEY_KEYWORDS = HashSet.make('TSNumberKeyword', 'TSStringKeyword', 'TSSymbolKeyword');

/**
 * The open dictionary target when a condition holds.
 */
const openDictionaryWhen = (isOpen: boolean): Option.Option<WideningTargetKind> => {
  if (!isOpen) {
    return Option.none();
  }

  return Option.some('open dictionary');
};

/**
 * Whether a type literal declares an index signature.
 */
const hasIndexSignature = (literal: ESTree.TSTypeLiteral): boolean => {
  return Array.some(literal.members, (member) => {
    return member.type === 'TSIndexSignature';
  });
};

/**
 * Body of the alias a key reference names, when that alias takes no type parameters and is not already being followed.
 * Key aliases are followed with the bindings of the enclosing expansion.
 */
const keyAliasBody = (reference: ESTree.TSTypeReference, name: string, resolution: TypeResolution): Option.Option<ResolvedType> => {
  if (HashSet.has(resolution.resolvingAliases, name)) {
    return Option.none();
  }

  const alias = Option.filter(visibleTypeAlias(name, reference, resolution.environment.typeAliases), (candidate) => {
    return (candidate.typeParameters?.params.length ?? 0) === 0;
  });

  return Option.map(alias, (declaration) => {
    return {
      resolution: {
        ...resolution,
        resolvingAliases: HashSet.add(resolution.resolvingAliases, name),
      },
      type: declaration.typeAnnotation,
    };
  });
};

/**
 * Where a key type reference leads: the type it stands for, or, failing that, whether it settles on a broad key.
 * Bound type parameters and plain aliases lead on; `PropertyKey` settles as broad.
 */
const requireKeyReferenceStep = (reference: ESTree.TSTypeReference, resolution: TypeResolution): Result.Result<ResolvedType, boolean> => {
  const name = typeReferenceName(reference);

  if (Option.isNone(name)) {
    return Result.fail(false);
  }

  const substitution = substitutedType(resolution.substitutions, name.value);

  if (Option.isSome(substitution)) {
    return Result.succeed({
      resolution,
      type: substitution.value,
    });
  }

  if (name.value === 'PropertyKey' && isBuiltIn(name.value, reference, resolution.environment)) {
    return Result.fail(true);
  }

  return Result.fromOption(keyAliasBody(reference, name.value, resolution), Function.constFalse);
};

/**
 * Whether a key type admits every key of a kind: `string`, `number`, `symbol`, or a union or alias containing one.
 * The resolution's alias set tracks the key aliases already followed.
 */
const isBroadMappedKey = (type: ESTree.TSType, resolution: TypeResolution): boolean => {
  const unwrapped = unwrapTransparentType(type);

  if (HashSet.has(BROAD_KEY_KEYWORDS, unwrapped.type)) {
    return true;
  }

  return Match.value(unwrapped).pipe(
    Match.discriminator('type')('TSUnionType', (union) => {
      return Array.some(union.types, (member) => {
        return isBroadMappedKey(member, resolution);
      });
    }),
    Match.discriminator('type')('TSTypeReference', (reference) => {
      return Result.match(requireKeyReferenceStep(reference, resolution), {
        onFailure: Function.identity,
        onSuccess: (next) => {
          return isBroadMappedKey(next.type, next.resolution);
        },
      });
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a key type is broad, following key aliases afresh under the given bindings.
 */
const isBroadKey = (key: ESTree.TSType, resolution: TypeResolution): boolean => {
  return isBroadMappedKey(key, initialResolution(resolution.environment, resolution.substitutions));
};

/**
 * Whether a key type is broad: `string`, `number`, `symbol`, or a union or alias containing one.
 */
export const isBroadKeyType = (key: ESTree.TSType, environment: TypeEnvironment): boolean => {
  return isBroadKey(key, initialResolution(environment));
};

/**
 * Whether a `Record` reference has a broad key type, or no key argument at all.
 */
const hasBroadRecordKey = (reference: ESTree.TSTypeReference, resolution: TypeResolution): boolean => {
  return Option.match(typeArgument(reference, 0), {
    onNone: Function.constTrue,
    onSome: (key) => {
      return isBroadKey(key, resolution);
    },
  });
};

/**
 * Broad target a non-reference type in an alias body is: `unknown`, `object` or an open dictionary.
 */
const structuralBroadTarget = (type: ESTree.TSType, resolution: TypeResolution): Option.Option<WideningTargetKind> => {
  return Match.value(type).pipe(
    Match.withReturnType<Option.Option<WideningTargetKind>>(),
    Match.discriminator('type')('TSUnknownKeyword', () => {
      return Option.some('unknown');
    }),
    Match.discriminator('type')('TSObjectKeyword', () => {
      return Option.some('object');
    }),
    Match.discriminator('type')('TSTypeLiteral', (literal) => {
      return openDictionaryWhen(hasIndexSignature(literal));
    }),
    Match.discriminator('type')('TSMappedType', (mapped) => {
      return openDictionaryWhen(isBroadKey(mapped.constraint, resolution));
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * Where a reference inside an alias body leads: the type it stands for, or, failing that, the target it settles on.
 * Bound type parameters, transparent wrappers and aliases lead on; `Record` settles on its key.
 */
const requireAliasReferenceStep = (reference: ESTree.TSTypeReference, name: string, resolution: TypeResolution): Result.Result<ResolvedType, Option.Option<WideningTargetKind>> => {
  if (HashMap.has(resolution.substitutions, name)) {
    return Result.fromOption(readIn(resolution, substitutedType(resolution.substitutions, name)), Option.none);
  }

  if (isTransparentWrapper(name, reference, resolution.environment)) {
    return Result.fromOption(readIn(resolution, typeArgument(reference, 0)), Option.none);
  }

  if (name === 'Record' && isBuiltIn(name, reference, resolution.environment)) {
    return Result.fail(openDictionaryWhen(hasBroadRecordKey(reference, resolution)));
  }

  return Result.fromOption(expandedAliasBody(reference, name, resolution), Option.none);
};

/**
 * Broad target an alias body resolves to: `unknown`, `object` or an open dictionary.
 */
const aliasBroadTarget = (type: ESTree.TSType, resolution: TypeResolution): Option.Option<WideningTargetKind> => {
  return Match.value(unwrapTransparentType(type)).pipe(
    Match.withReturnType<Option.Option<WideningTargetKind>>(),
    Match.discriminator('type')('TSTypeReference', (reference) => {
      const name = typeReferenceName(reference);

      if (Option.isNone(name)) {
        return Option.none();
      }

      return Result.match(requireAliasReferenceStep(reference, name.value, resolution), {
        onFailure: Function.identity,
        onSuccess: (next) => {
          return aliasBroadTarget(next.type, next.resolution);
        },
      });
    }),
    Match.orElse((other) => {
      return structuralBroadTarget(other, resolution);
    }),
  );
};

/**
 * Whether an alias declares type parameters.
 */
const isGenericAlias = (alias: ESTree.TSTypeAliasDeclaration): boolean => {
  return (alias.typeParameters?.params.length ?? 0) > 0;
};

/**
 * Target an alias reference resolves to; a generic alias over an open dictionary is a generic container.
 */
const aliasWideningTarget = (reference: ESTree.TSTypeReference, name: string, environment: TypeEnvironment): Option.Option<WideningTargetKind> => {
  return Option.flatMap(expandAlias(reference, name, initialResolution(environment)), ({ alias, resolution }) => {
    const target = aliasBroadTarget(alias.typeAnnotation, resolution);

    if (!isGenericAlias(alias)) {
      return target;
    }

    return Option.as(
      Option.filter(target, (kind) => {
        return kind === 'open dictionary';
      }),
      'generic container',
    );
  });
};

/**
 * Where a type reference leads: the wrapped type of a transparent wrapper, or, failing that, the target it settles on.
 * `Record` settles on its key and other references on the alias they name.
 */
const requireWideningReferenceStep = (reference: ESTree.TSTypeReference, name: string, environment: TypeEnvironment): Result.Result<ESTree.TSType, Option.Option<WideningTargetKind>> => {
  if (isTransparentWrapper(name, reference, environment)) {
    return Result.fromOption(typeArgument(reference, 0), Option.none);
  }

  if (name === 'Record' && isBuiltIn(name, reference, environment)) {
    return Result.fail(openDictionaryWhen(hasBroadRecordKey(reference, initialResolution(environment))));
  }

  return Result.fail(aliasWideningTarget(reference, name, environment));
};

/**
 * Target a type literal is: an open dictionary with an index signature, otherwise an anonymous object unless it is empty.
 */
const literalWideningTarget = (literal: ESTree.TSTypeLiteral): Option.Option<WideningTargetKind> => {
  if (hasIndexSignature(literal)) {
    return Option.some('open dictionary');
  }

  if (Array.isReadonlyArrayEmpty(literal.members)) {
    return Option.none();
  }

  return Option.some('anonymous object');
};

/**
 * Target a non-reference type is: `unknown`, `object`, a type literal's target, or an open mapped type.
 */
const structuralWideningTarget = (type: ESTree.TSType, environment: TypeEnvironment): Option.Option<WideningTargetKind> => {
  return Match.value(type).pipe(
    Match.withReturnType<Option.Option<WideningTargetKind>>(),
    Match.discriminator('type')('TSUnknownKeyword', () => {
      return Option.some('unknown');
    }),
    Match.discriminator('type')('TSObjectKeyword', () => {
      return Option.some('object');
    }),
    Match.discriminator('type')('TSTypeLiteral', literalWideningTarget),
    Match.discriminator('type')('TSMappedType', (mapped) => {
      return openDictionaryWhen(isBroadKey(mapped.constraint, initialResolution(environment)));
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * Broad or anonymous target an explicit type is, if a known value flowing into it loses evidence.
 */
export const classifyWideningTarget = (type: ESTree.TSType, environment: TypeEnvironment): Option.Option<WideningTargetKind> => {
  return Match.value(unwrapTransparentType(type)).pipe(
    Match.withReturnType<Option.Option<WideningTargetKind>>(),
    Match.discriminator('type')('TSTypeReference', (reference) => {
      const name = typeReferenceName(reference);

      if (Option.isNone(name)) {
        return Option.none();
      }

      return Result.match(requireWideningReferenceStep(reference, name.value, environment), {
        onFailure: Function.identity,
        onSuccess: (wrapped) => {
          return classifyWideningTarget(wrapped, environment);
        },
      });
    }),
    Match.orElse((structural) => {
      return structuralWideningTarget(structural, environment);
    }),
  );
};
