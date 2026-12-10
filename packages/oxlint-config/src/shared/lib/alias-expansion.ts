import { Array, Function, HashMap, HashSet, Match, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { visibleTypeAlias } from './type-alias-resolution.ts';
import type { TypeEnvironment } from './type-environment.ts';
import { typeArgument, typeReferenceName, unwrapTransparentType } from './type-references.ts';

/**
 * Types bound to the type parameters of the aliases being expanded, by parameter name.
 */
export type Substitutions = HashMap.HashMap<string, ESTree.TSType>;

/**
 * State of an alias expansion: the environment, the bound type parameters and the aliases already being expanded.
 */
export interface TypeResolution {
  readonly environment: TypeEnvironment;
  readonly resolvingAliases: HashSet.HashSet<string>;
  readonly substitutions: Substitutions;
}

/**
 * An alias reference expanded one step: the alias and the resolution its body is read in.
 */
interface ExpandedAlias {
  readonly alias: ESTree.TSTypeAliasDeclaration;
  readonly resolution: TypeResolution;
}

/**
 * A type to read next, with the resolution it is read in.
 */
export interface ResolvedType {
  readonly resolution: TypeResolution;
  readonly type: ESTree.TSType;
}

/**
 * Resolution at the start of an expansion, with the given type parameter bindings and no alias in progress.
 */
export const initialResolution = (environment: TypeEnvironment, substitutions: Substitutions = HashMap.empty()): TypeResolution => {
  return {
    environment,
    resolvingAliases: HashSet.empty(),
    substitutions,
  };
};

/**
 * An optional type, read in the given resolution.
 */
export const readIn = (resolution: TypeResolution, type: Option.Option<ESTree.TSType>): Option.Option<ResolvedType> => {
  return Option.map(type, (present) => {
    return {
      resolution,
      type: present,
    };
  });
};

/**
 * Whether a type is a reference to `name` without type arguments.
 */
const isUnappliedReferenceTo = (type: ESTree.TSType, name: string): boolean => {
  const unwrapped = unwrapTransparentType(type);

  return Match.value(unwrapped).pipe(
    Match.discriminator('type')('TSTypeReference', (reference) => {
      return Option.contains(typeReferenceName(reference), name) && (reference.typeArguments?.params.length ?? 0) === 0;
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Type bound to a type parameter, unless it is bound to its own unapplied name and so carries no information.
 */
export const substitutedType = (substitutions: Substitutions, name: string): Option.Option<ESTree.TSType> => {
  return Option.filter(HashMap.get(substitutions, name), (bound) => {
    return !isUnappliedReferenceTo(bound, name);
  });
};

/**
 * Type argument with references to already bound type parameters replaced by their bindings.
 */
const resolvedSubstitutionArgument = (type: ESTree.TSType, substitutions: Substitutions, resolving: HashSet.HashSet<string>): ESTree.TSType => {
  return Match.value(unwrapTransparentType(type)).pipe(
    Match.discriminator('type')('TSTypeReference', (reference) => {
      const resolved = Option.flatMap(typeReferenceName(reference), (name) => {
        if (HashSet.has(resolving, name)) {
          return Option.none();
        }

        return Option.map(HashMap.get(substitutions, name), (bound) => {
          return resolvedSubstitutionArgument(bound, substitutions, HashSet.add(resolving, name));
        });
      });

      return Option.getOrElse(resolved, Function.constant(type));
    }),
    Match.orElse(Function.constant(type)),
  );
};

/**
 * Bindings with one more alias type parameter bound to its explicit argument or, failing that, its default.
 */
const bindTypeParameter = (substitutions: Substitutions, parameter: ESTree.TSTypeParameter, explicitArgument: Option.Option<ESTree.TSType>): Option.Option<Substitutions> => {
  const argument = Option.orElse(explicitArgument, () => {
    return Option.fromNullishOr(parameter.default);
  });

  return Option.map(argument, (type) => {
    return HashMap.set(substitutions, parameter.name.name, resolvedSubstitutionArgument(type, substitutions, HashSet.empty()));
  });
};

/**
 * Bindings of every type parameter of an alias at a reference, or none when a parameter has neither argument nor
 * default.
 */
export const aliasSubstitutions = (alias: ESTree.TSTypeAliasDeclaration, reference: ESTree.TSTypeReference, base: Substitutions): Option.Option<Substitutions> => {
  return Array.reduce(alias.typeParameters?.params ?? [], Option.some(base), (substitutions, parameter, index) => {
    return Option.flatMap(substitutions, (bound) => {
      return bindTypeParameter(bound, parameter, typeArgument(reference, index));
    });
  });
};

/**
 * Visible alias a reference names, expanded with its type parameters bound, unless that alias is already being
 * expanded.
 */
export const expandAlias = (reference: ESTree.TSTypeReference, name: string, resolution: TypeResolution): Option.Option<ExpandedAlias> => {
  if (HashSet.has(resolution.resolvingAliases, name)) {
    return Option.none();
  }

  return Option.flatMap(visibleTypeAlias(name, reference, resolution.environment.typeAliases), (alias) => {
    return Option.map(aliasSubstitutions(alias, reference, resolution.substitutions), (substitutions) => {
      return {
        alias,
        resolution: {
          environment: resolution.environment,
          resolvingAliases: HashSet.add(resolution.resolvingAliases, name),
          substitutions,
        },
      };
    });
  });
};

/**
 * Body of the alias a reference names, read in the expanded resolution.
 */
export const expandedAliasBody = (reference: ESTree.TSTypeReference, name: string, resolution: TypeResolution): Option.Option<ResolvedType> => {
  return Option.map(expandAlias(reference, name, resolution), (expanded) => {
    return {
      resolution: expanded.resolution,
      type: expanded.alias.typeAnnotation,
    };
  });
};
