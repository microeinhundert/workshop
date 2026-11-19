import { Array, Function, HashMap, HashSet, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { createTypeAliasEnvironment, hasVisibleTypeBinding, type TypeAliasEnvironment, visibleTypeAlias } from './type-alias-resolution.ts';

/**
 * Global utility types the dictionary rules understand, unless a local declaration shadows them.
 */
const BUILT_INS = HashSet.make('NonNullable', 'Omit', 'Partial', 'Pick', 'PropertyKey', 'Readonly', 'Record', 'Required');

/**
 * Built-in wrappers that keep the dictionary and value structure of their first type argument.
 */
const TRANSPARENT_WRAPPERS = HashSet.make('NonNullable', 'Partial', 'Readonly', 'Required');

/**
 * Types bound to the type parameters of the aliases being expanded, by parameter name.
 */
export type Substitutions = HashMap.HashMap<string, ESTree.TSType>;

/**
 * Module-level interfaces by name, with the lexical type aliases and type bindings of a program.
 */
export interface TypeEnvironment {
  readonly interfaces: Readonly<Record<string, Array.NonEmptyReadonlyArray<ESTree.TSInterfaceDeclaration>>>;
  readonly typeAliases: TypeAliasEnvironment;
}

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
export interface ExpandedAlias {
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
 * Declaration a module-level statement introduces, looking through `export` and `export default`.
 */
const declaredNode = (statement: ESTree.Statement): Option.Option<ESTree.Node> => {
  if (statement.type === 'ExportNamedDeclaration' || statement.type === 'ExportDefaultDeclaration') {
    return Option.fromNullishOr(statement.declaration);
  }

  return Option.some(statement);
};

/**
 * Interface a module-level statement declares, if it declares one.
 */
const declaredInterface = (statement: ESTree.Statement): Option.Option<ESTree.TSInterfaceDeclaration> => {
  return Option.flatMap(declaredNode(statement), (node) => {
    if (node.type !== 'TSInterfaceDeclaration') {
      return Option.none();
    }

    return Option.some(node);
  });
};

/**
 * Type environment of a program: its module-level interfaces and its lexical type aliases.
 */
export const createTypeEnvironment = (program: ESTree.Program, visitorKeys: Readonly<Record<string, readonly string[]>>): TypeEnvironment => {
  const interfaces = Array.getSomes(Array.map(program.body, declaredInterface));

  return {
    interfaces: Array.groupBy(interfaces, (declaration) => {
      return declaration.id.name;
    }),
    typeAliases: createTypeAliasEnvironment(program, visitorKeys),
  };
};

/**
 * Resolution at the start of an expansion, with the given type parameter bindings and no alias in progress.
 */
export const initialResolution = (environment: TypeEnvironment, substitutions: Substitutions = HashMap.empty()): TypeResolution => {
  return { environment, resolvingAliases: HashSet.empty(), substitutions };
};

/**
 * An optional type, read in the given resolution.
 */
export const readIn = (resolution: TypeResolution, type: Option.Option<ESTree.TSType>): Option.Option<ResolvedType> => {
  return Option.map(type, (present) => {
    return { resolution, type: present };
  });
};

/**
 * Name of a type reference, when it is a plain identifier rather than a qualified name.
 */
export const typeReferenceName = (reference: ESTree.TSTypeReference): Option.Option<string> => {
  if (reference.typeName.type !== 'Identifier') {
    return Option.none();
  }

  return Option.some(reference.typeName.name);
};

/**
 * Type argument at a position of a type reference.
 */
export const typeArgument = (reference: ESTree.TSTypeReference, index: number): Option.Option<ESTree.TSType> => {
  return Array.get(reference.typeArguments?.params ?? [], index);
};

/**
 * Whether a name refers to the global utility type at this use, not to a local declaration that shadows it.
 */
export const isBuiltIn = (name: string, use: ESTree.Node, environment: TypeEnvironment): boolean => {
  return HashSet.has(BUILT_INS, name) && !hasVisibleTypeBinding(name, use, environment.typeAliases);
};

/**
 * Whether a reference names a built-in wrapper that keeps the structure of its first type argument.
 */
export const isTransparentWrapper = (name: string, reference: ESTree.TSTypeReference, environment: TypeEnvironment): boolean => {
  return HashSet.has(TRANSPARENT_WRAPPERS, name) && isBuiltIn(name, reference, environment);
};

/**
 * Type inside parentheses and `readonly` operators, which change neither its keys nor its values.
 */
export const unwrapTransparentType = (type: ESTree.TSType): ESTree.TSType => {
  if (type.type === 'TSParenthesizedType') {
    return unwrapTransparentType(type.typeAnnotation);
  }

  if (type.type === 'TSTypeOperator' && type.operator === 'readonly') {
    return unwrapTransparentType(type.typeAnnotation);
  }

  return type;
};

/**
 * Whether a type is a reference to `name` without type arguments.
 */
const isUnappliedReferenceTo = (type: ESTree.TSType, name: string): boolean => {
  const unwrapped = unwrapTransparentType(type);

  return unwrapped.type === 'TSTypeReference' && Option.contains(typeReferenceName(unwrapped), name) && (unwrapped.typeArguments?.params.length ?? 0) === 0;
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
  const unwrapped = unwrapTransparentType(type);

  if (unwrapped.type !== 'TSTypeReference') {
    return type;
  }

  const resolved = Option.flatMap(typeReferenceName(unwrapped), (name) => {
    if (HashSet.has(resolving, name)) {
      return Option.none();
    }

    return Option.map(HashMap.get(substitutions, name), (bound) => {
      return resolvedSubstitutionArgument(bound, substitutions, HashSet.add(resolving, name));
    });
  });

  return Option.getOrElse(resolved, Function.constant(type));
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
 * Bindings of every type parameter of an alias at a reference, or none when a parameter has neither argument nor default.
 */
export const aliasSubstitutions = (alias: ESTree.TSTypeAliasDeclaration, reference: ESTree.TSTypeReference, base: Substitutions): Option.Option<Substitutions> => {
  return Array.reduce(alias.typeParameters?.params ?? [], Option.some(base), (substitutions, parameter, index) => {
    return Option.flatMap(substitutions, (bound) => {
      return bindTypeParameter(bound, parameter, typeArgument(reference, index));
    });
  });
};

/**
 * Visible alias a reference names, expanded with its type parameters bound, unless that alias is already being expanded.
 */
export const expandAlias = (reference: ESTree.TSTypeReference, name: string, resolution: TypeResolution): Option.Option<ExpandedAlias> => {
  if (HashSet.has(resolution.resolvingAliases, name)) {
    return Option.none();
  }

  return Option.flatMap(visibleTypeAlias(name, reference, resolution.environment.typeAliases), (alias) => {
    return Option.map(aliasSubstitutions(alias, reference, resolution.substitutions), (substitutions) => {
      return { alias, resolution: { environment: resolution.environment, resolvingAliases: HashSet.add(resolution.resolvingAliases, name), substitutions } };
    });
  });
};

/**
 * Body of the alias a reference names, read in the expanded resolution.
 */
export const expandedAliasBody = (reference: ESTree.TSTypeReference, name: string, resolution: TypeResolution): Option.Option<ResolvedType> => {
  return Option.map(expandAlias(reference, name, resolution), (expanded) => {
    return { resolution: expanded.resolution, type: expanded.alias.typeAnnotation };
  });
};
