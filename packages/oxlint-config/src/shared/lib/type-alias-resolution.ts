import { Array, Function, HashMap, HashSet, Match, Option, Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import type { VisitorKeys } from './child-nodes.ts';
import { bindsTypeParameter } from './lexical-type-parameters.ts';
import { collectTypeBindings, nearestTypeBindings, type TypeBindingsByName } from './type-bindings.ts';

/**
 * Built-in wrappers that keep the dictionary and value structure of their first type argument, so `Readonly<unknown>`
 * stays as broad as `unknown` and `NonNullable<object>` as `object`.
 */
export const TRANSPARENT_WRAPPERS = HashSet.make('NonNullable', 'Partial', 'Readonly', 'Required');

/**
 * The transparent wrappers that keep `undefined` in their first type argument: all but `NonNullable`, which removes it
 * (`NonNullable<string | undefined>` is `string`).
 */
export const UNDEFINED_KEEPING_WRAPPERS = HashSet.remove(TRANSPARENT_WRAPPERS, 'NonNullable');

/**
 * What a match resolves types against: the declarations of the program, and the built-in wrappers it looks through.
 */
export interface MatchContext {
  readonly environment: TypeAliasEnvironment;
  readonly wrappers: HashSet.HashSet<string>;
}

/**
 * The type declarations of one program, for resolving type names at their uses.
 */
export interface TypeAliasEnvironment {
  readonly bindingsByName: TypeBindingsByName;
  readonly visitorKeys: VisitorKeys;
}

/**
 * Decides whether a resolved type matches, calling `matches` to resolve and test a nested type.
 */
export type ResolvedTypeMatcher = (type: ESTree.TSType, matches: Predicate.Predicate<ESTree.TSType>) => boolean;

/**
 * A type argument bound to an alias parameter, with the substitutions in effect where the argument was written.
 */
interface Substitution {
  readonly substitutions: Substitutions;
  readonly type: ESTree.TSType;
}

/**
 * Type arguments bound to alias parameters, by parameter name.
 */
type Substitutions = HashMap.HashMap<string, Substitution>;

/**
 * Resolution state of a type: its parameter substitutions and the aliases being expanded around it, which stop cycles.
 */
interface ResolutionFrame {
  readonly resolvingAliases: readonly ESTree.TSTypeAliasDeclaration[];
  readonly substitutions: Substitutions;
}

/**
 * A type with the resolution state it is evaluated in.
 */
interface ResolvedType {
  readonly frame: ResolutionFrame;
  readonly type: ESTree.TSType;
}

/**
 * Environments already built, by program, so that every rule linting a file shares one.
 * A WeakMap because programs are identified by reference and released with their file.
 */
const ENVIRONMENTS_BY_PROGRAM = new WeakMap<ESTree.Program, TypeAliasEnvironment>();

/**
 * Collects every lexical type alias and competing type binding in a program.
 */
export const createTypeAliasEnvironment = (program: ESTree.Program, visitorKeys: VisitorKeys): TypeAliasEnvironment => {
  const cached = ENVIRONMENTS_BY_PROGRAM.get(program);

  if (Predicate.isNotUndefined(cached)) {
    return cached;
  }

  const environment = {
    bindingsByName: collectTypeBindings(program, visitorKeys),
    visitorKeys,
  };

  ENVIRONMENTS_BY_PROGRAM.set(program, environment);

  return environment;
};

/**
 * The alias a name refers to at a use: the single nearest binding of that name, unless a type parameter shadows it.
 */
export const visibleTypeAlias = (name: string, use: ESTree.Node, environment: TypeAliasEnvironment): Option.Option<ESTree.TSTypeAliasDeclaration> => {
  if (bindsTypeParameter(name, use, environment.visitorKeys)) {
    return Option.none();
  }

  const bindings = nearestTypeBindings(environment.bindingsByName, name, use);

  if (!Predicate.isTupleOf(bindings, 1)) {
    return Option.none();
  }

  return Option.flatMap(Array.head(bindings), (binding) => {
    return binding.alias;
  });
};

/**
 * Whether a local declaration or type parameter shadows a built-in type name at a use.
 */
export const hasVisibleTypeBinding = (name: string, use: ESTree.Node, environment: TypeAliasEnvironment): boolean => {
  return bindsTypeParameter(name, use, environment.visitorKeys) || Array.isReadonlyArrayNonEmpty(nearestTypeBindings(environment.bindingsByName, name, use));
};

/**
 * The argument a reference supplies for an alias parameter.
 * An explicit argument resolves where the reference is written; a default resolves among the parameters bound before it.
 */
const parameterSubstitution = (
  parameter: ESTree.TSTypeParameter,
  explicitArgument: Option.Option<ESTree.TSType>,
  scopes: {
    readonly bound: Substitutions;
    readonly reference: Substitutions;
  },
): Option.Option<Substitution> => {
  if (Option.isSome(explicitArgument)) {
    return Option.some({
      substitutions: scopes.reference,
      type: explicitArgument.value,
    });
  }

  return Option.map(Option.fromNullishOr(parameter.default), (type) => {
    return {
      substitutions: scopes.bound,
      type,
    };
  });
};

/**
 * Substitutions inside an alias body for a reference to it, or none when a parameter has neither argument nor default.
 */
const aliasSubstitutions = (alias: ESTree.TSTypeAliasDeclaration, reference: ESTree.TSTypeReference, base: Substitutions): Option.Option<Substitutions> => {
  const typeArguments = reference.typeArguments?.params ?? [];

  return Array.reduce(alias.typeParameters?.params ?? [], Option.some(base), (substitutions, parameter, index) => {
    return Option.flatMap(substitutions, (bound) => {
      return Option.map(
        parameterSubstitution(parameter, Array.get(typeArguments, index), {
          bound,
          reference: base,
        }),
        (substitution) => {
          return HashMap.set(bound, parameter.name.name, substitution);
        },
      );
    });
  });
};

/**
 * The argument a bare reference to an alias parameter stands for.
 */
const substitutedType = (name: string, reference: ESTree.TSTypeReference, frame: ResolutionFrame): Option.Option<ResolvedType> => {
  if (Predicate.isNotNullish(reference.typeArguments) && Array.isReadonlyArrayNonEmpty(reference.typeArguments.params)) {
    return Option.none();
  }

  return Option.map(HashMap.get(frame.substitutions, name), (substitution) => {
    return {
      frame: {
        ...frame,
        substitutions: substitution.substitutions,
      },
      type: substitution.type,
    };
  });
};

/**
 * The body of the alias a reference names, with the reference's arguments substituted, unless that alias is already being expanded.
 */
const expandedAlias = (
  name: string,
  reference: ESTree.TSTypeReference,
  context: {
    readonly environment: TypeAliasEnvironment;
    readonly frame: ResolutionFrame;
  },
): Option.Option<ResolvedType> => {
  const { environment, frame } = context;

  const alias = Option.filter(visibleTypeAlias(name, reference, environment), (candidate) => {
    return !Array.some(frame.resolvingAliases, (resolving) => {
      return resolving === candidate;
    });
  });

  return Option.flatMap(alias, (declaration) => {
    return Option.map(aliasSubstitutions(declaration, reference, frame.substitutions), (substitutions) => {
      return {
        frame: {
          resolvingAliases: Array.append(frame.resolvingAliases, declaration),
          substitutions,
        },
        type: declaration.typeAnnotation,
      };
    });
  });
};

/**
 * The first type argument of a built-in transparent wrapper (`Readonly<unknown>` → `unknown`), unless a local
 * declaration shadows the wrapper's name.
 */
const unwrappedWrapper = (
  name: string,
  reference: ESTree.TSTypeReference,
  context: {
    readonly frame: ResolutionFrame;
    readonly match: MatchContext;
  },
): Option.Option<ResolvedType> => {
  if (!HashSet.has(context.match.wrappers, name) || hasVisibleTypeBinding(name, reference, context.match.environment)) {
    return Option.none();
  }

  return Option.map(Array.head(reference.typeArguments?.params ?? []), (type) => {
    return {
      frame: context.frame,
      type,
    };
  });
};

/**
 * What a named type reference resolves to: a substituted parameter, an expanded alias or the argument of a transparent
 * wrapper; none for any other type.
 */
const resolveReference = (type: ESTree.TSType, frame: ResolutionFrame, match: MatchContext): Option.Option<ResolvedType> => {
  if (type.type !== 'TSTypeReference' || type.typeName.type !== 'Identifier') {
    return Option.none();
  }

  const { name } = type.typeName;

  return Option.orElse(substitutedType(name, type, frame), () => {
    return Option.orElse(
      expandedAlias(name, type, {
        environment: match.environment,
        frame,
      }),
      () => {
        return unwrappedWrapper(name, type, {
          frame,
          match,
        });
      },
    );
  });
};

/**
 * Matches a type after resolving visible aliases and substituting their type parameters, looking through the wrappers of
 * the context.
 */
export const resolvedTypeMatchesThrough = (type: ESTree.TSType, context: MatchContext, matcher: ResolvedTypeMatcher): boolean => {
  /**
   * Resolves a type in its frame until it is no longer a reference, then applies the matcher to it.
   */
  const matches = (current: ESTree.TSType, frame: ResolutionFrame): boolean => {
    return Option.match(resolveReference(current, frame, context), {
      onNone: () => {
        return matcher(current, (child) => {
          return matches(child, frame);
        });
      },
      onSome: (resolved) => {
        return matches(resolved.type, resolved.frame);
      },
    });
  };

  return matches(type, {
    resolvingAliases: [],
    substitutions: HashMap.empty(),
  });
};

/**
 * Matches a type after resolving visible aliases and substituting their type parameters, looking through every transparent
 * wrapper.
 */
export const resolvedTypeMatches = (type: ESTree.TSType, environment: TypeAliasEnvironment, matcher: ResolvedTypeMatcher): boolean => {
  return resolvedTypeMatchesThrough(
    type,
    {
      environment,
      wrappers: TRANSPARENT_WRAPPERS,
    },
    matcher,
  );
};

/**
 * Matcher for a keyword type such as `unknown`, `object` or `undefined`, also found inside parentheses and union members.
 */
export const keywordMatcher = (keyword: 'TSObjectKeyword' | 'TSUndefinedKeyword' | 'TSUnknownKeyword'): ResolvedTypeMatcher => {
  return (type, matches) => {
    if (type.type === keyword) {
      return true;
    }

    return Match.value(type).pipe(
      Match.discriminator('type')('TSParenthesizedType', (parenthesized) => {
        return matches(parenthesized.typeAnnotation);
      }),
      Match.discriminator('type')('TSUnionType', (union) => {
        return Array.some(union.types, matches);
      }),
      Match.orElse(Function.constFalse),
    );
  };
};

/**
 * Matches `unknown`, alone, parenthesized, in a union, through a local alias or inside a transparent wrapper.
 */
export const UNKNOWN_TYPE = keywordMatcher('TSUnknownKeyword');
