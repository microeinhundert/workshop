import { Array, Function, Match, Number, Option, pipe, Predicate, Record, Tuple } from 'effect';
import type { ArrowFunctionExpression, Function as FunctionNode, ParamPattern, TSCallSignatureDeclaration, TSFunctionType, TSType, TSTypeParameter } from 'oxc-parser';

import { chainOf, type Located } from './effect-alias-chain.ts';
import { type Definition, identifierName, isFunctionDeclaration, type Resolve, type Scope } from './effect-source-scope.ts';

/**
 * One parameter of an overload.
 */
interface Parameter {
  readonly name: string;
  readonly required: boolean;
  readonly rest: boolean;
}

/**
 * The parameters of one overload, and whether it returns a function (a data-last overload).
 */
export interface Overload {
  readonly constraints: {
    readonly [key: string]: TSType;
  };
  readonly curried: boolean;
  readonly first: Option.Option<TSType>;
  readonly parameters: readonly Parameter[];
  /**
   * The annotated return type of the overload, which `returnsDual` reads once the overloads of a type can be told
   * apart.
   */
  readonly returned: Option.Option<TSType>;
  readonly typeParameters: readonly string[];
}

/**
 * Anything with the parameters and the return type of a signature.
 */
type Signature = ArrowFunctionExpression | FunctionNode | TSCallSignatureDeclaration | TSFunctionType;

/**
 * The names a unary helper gives its data: the `self` of a helper or the `collection` of a conversion.
 */
const UNARY_NAMES: readonly string[] = ['collection', 'self'];

/**
 * The parameter a rest element declares.
 */
const UNNAMED_REST: Parameter = {
  name: '',
  required: false,
  rest: true,
};

/**
 * The parameter a pattern with a default value declares.
 */
const UNNAMED_OPTIONAL: Parameter = {
  name: '',
  required: false,
  rest: false,
};

/**
 * The parameter a destructuring pattern declares.
 */
const UNNAMED_REQUIRED: Parameter = {
  name: '',
  required: true,
  rest: false,
};

/**
 * The parameter a pattern declares.
 */
const parameterOf = (param: ParamPattern): Parameter => {
  return Match.value(param).pipe(
    Match.discriminator('type')('Identifier', ({ name, optional }) => {
      return {
        name,
        required: !(optional ?? false),
        rest: false,
      };
    }),
    Match.discriminator('type')('RestElement', Function.constant(UNNAMED_REST)),
    Match.discriminator('type')('AssignmentPattern', Function.constant(UNNAMED_OPTIONAL)),
    Match.orElse(Function.constant(UNNAMED_REQUIRED)),
  );
};

/**
 * The type a parameter is annotated with.
 */
const typeOfParameter = (param: ParamPattern): Option.Option<TSType> => {
  return Match.value(param).pipe(
    Match.discriminator('type')('Identifier', ({ typeAnnotation }) => {
      return Option.fromNullishOr(typeAnnotation?.typeAnnotation);
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * The constraints of the type parameters of a signature, by the name of the parameter.
 */
const constraintsOf = (typeParameters: readonly TSTypeParameter[]): Overload['constraints'] => {
  return Record.fromEntries(
    Array.flatMap(typeParameters, ({ constraint, name }) => {
      return pipe(
        constraint,
        Option.fromNullishOr,
        Option.map((type) => {
          return Tuple.make(name.name, type);
        }),
        Option.toArray,
      );
    }),
  );
};

/**
 * The overload a signature declares.
 */
const overloadOf = (signature: Signature): Overload => {
  const typeParameters = signature.typeParameters?.params ?? [];

  return {
    constraints: constraintsOf(typeParameters),
    curried: Option.exists(Option.fromNullishOr(signature.returnType?.typeAnnotation), ({ type }) => {
      return type === 'TSFunctionType';
    }),
    first: Option.flatMap(Array.head(signature.params), typeOfParameter),
    parameters: Array.map(signature.params, parameterOf),
    returned: Option.fromNullishOr(signature.returnType?.typeAnnotation),
    typeParameters: Array.map(typeParameters, ({ name }) => {
      return name.name;
    }),
  };
};

/**
 * The overloads a type declares: the call signatures of an object type, a function type, or each part of an
 * intersection.
 */
const overloadsOfType = (type: TSType): readonly Overload[] => {
  return Match.value(type).pipe(
    Match.discriminator('type')('TSTypeLiteral', ({ members }) => {
      return Array.flatMap(members, (member) => {
        return Match.value(member).pipe(
          Match.discriminator('type')('TSCallSignatureDeclaration', (signature) => {
            return [overloadOf(signature)];
          }),
          Match.orElse(Function.constant([])),
        );
      });
    }),
    Match.discriminator('type')('TSFunctionType', (signature) => {
      return [overloadOf(signature)];
    }),
    Match.discriminator('type')('TSIntersectionType', ({ types }) => {
      return Array.flatMap(types, overloadsOfType);
    }),
    Match.orElse(Function.constant([])),
  );
};

/**
 * The overloads one definition declares: its type annotation, or the signature of a function or an arrow function.
 */
const overloadsOfDefinition = (definition: Definition): readonly Overload[] => {
  return Match.value(definition).pipe(
    Match.when(isFunctionDeclaration, (signature) => {
      return [overloadOf(signature)];
    }),
    Match.orElse(({ id, init }) => {
      return Option.match(Option.fromNullishOr(id.typeAnnotation?.typeAnnotation), {
        onNone: () => {
          return Match.value(init).pipe(
            Match.withReturnType<readonly Overload[]>(),
            Match.discriminator('type')('ArrowFunctionExpression', 'FunctionExpression', (signature) => {
              return [overloadOf(signature)];
            }),
            Match.orElse(Function.constant([])),
          );
        },
        onSome: overloadsOfType,
      });
    }),
  );
};

/**
 * Whether a definition is one signature of an overloaded function.
 */
const isDeclaredSignature = (definition: Definition): definition is FunctionNode => {
  return definition.type === 'TSDeclareFunction';
};

/**
 * The overload a definition declares when it is one signature of an overloaded function.
 */
const signatureOf = ([, definition]: Located): readonly Overload[] => {
  return Match.value(definition).pipe(
    Match.withReturnType<readonly Overload[]>(),
    Match.when(isDeclaredSignature, (signature) => {
      return [overloadOf(signature)];
    }),
    Match.orElse(Function.constant([])),
  );
};

/**
 * The overloads of a name: those of the function declarations that list overload signatures, or those of the first
 * definition along the aliases it follows that declares any.
 */
export const overloadsOfName = (scope: Scope, name: string, resolve: Resolve): readonly Overload[] => {
  const chain = chainOf(scope, name, resolve);
  const declared = Array.flatMap(chain, signatureOf);

  return Array.match(declared, {
    onEmpty: () => {
      return pipe(
        chain,
        Array.map(([, definition]) => {
          return overloadsOfDefinition(definition);
        }),
        Array.findFirst(Array.isReadonlyArrayNonEmpty),
        Option.getOrElse(Function.constant([])),
      );
    },
    onNonEmpty: Function.constant(declared),
  });
};

/**
 * How many arguments an overload requires.
 */
export const requiredCount = (overload: Overload): number => {
  return Array.filter(overload.parameters, ({ required }) => {
    return required;
  }).length;
};

/**
 * The most arguments a data-last overload takes: all of its parameters, or no limit when it takes a rest parameter.
 */
const argumentLimit = (overload: Overload): number => {
  const hasRest = Array.some(overload.parameters, ({ rest }) => {
    return rest;
  });

  if (hasRest) {
    return Infinity;
  }

  return overload.parameters.length;
};

/**
 * The fewest arguments that prove a call data-first by the signatures: a data-first overload (one that returns no
 * function) takes one required argument more than a data-last one (one that returns a function and takes at least one
 * argument: a builder such as `Atom.fn()` is none), whatever the first parameter is called, so any call with more
 * arguments than the widest data-last overload takes can only be the data-first form. None when no overload pairs up or
 * a data-last overload takes a rest parameter.
 */
export const signatureThreshold = (overloads: readonly Overload[]): Option.Option<number> => {
  const dataLast = Array.filter(overloads, ({ curried }) => {
    return curried;
  });

  const dataFirst = Array.filter(overloads, (overload) => {
    return (
      !overload.curried &&
      Array.some(dataLast, (last) => {
        return requiredCount(last) >= 1 && requiredCount(last) === requiredCount(overload) - 1;
      })
    );
  });

  const widest = Number.ReducerMax.combineAll(Array.map(dataLast, argumentLimit));

  return pipe(
    Number.ReducerMin.combineAll(Array.map(dataFirst, requiredCount)),
    Option.liftPredicate(() => {
      return Array.isReadonlyArrayNonEmpty(dataFirst) && widest < Infinity;
    }),
    Option.map(Number.max(widest + 1)),
  );
};

/**
 * Whether a type names a concrete type that holds data (`Option<A>`, `Flag<A>`, `Iterable<A>`), and not a type
 * parameter (`A`, the `value` a constructor wraps) or a primitive.
 */
const isDataType = (type: TSType, typeParameters: readonly string[]): boolean => {
  return Match.value(type).pipe(
    Match.discriminator('type')('TSTypeReference', ({ typeName }) => {
      return !Option.exists(identifierName(typeName), (name) => {
        return Array.contains(typeParameters, name);
      });
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether an overload is a data-last form, the function a call of the helper with its options returns.
 */
const isCurried: Predicate.Predicate<Overload> = ({ curried }) => {
  return curried;
};

/**
 * Whether an overload declares exactly one parameter.
 */
const hasOneParameter: Predicate.Predicate<Overload> = ({ parameters }) => {
  return Predicate.isTupleOf(parameters, 1);
};

/**
 * Whether an overload requires exactly one argument.
 */
const requiresOneArgument: Predicate.Predicate<Overload> = (overload) => {
  return requiredCount(overload) === 1;
};

/**
 * Whether an overload names one of its parameters as the data a unary helper takes (`self`, `collection`).
 */
const namesItsData: Predicate.Predicate<Overload> = ({ parameters }) => {
  return Array.some(parameters, ({ name }) => {
    return Array.contains(UNARY_NAMES, name);
  });
};

/**
 * Whether the first parameter of an overload is typed as a data type of the module, not as a bare type parameter.
 */
const typesItsData: Predicate.Predicate<Overload> = ({ first, typeParameters }) => {
  return Option.exists(first, (type) => {
    return isDataType(type, typeParameters);
  });
};

/**
 * Whether an overload is the one function of a unary helper: not curried, one required parameter, and that parameter is
 * the data.
 */
const isUnaryOverload: Predicate.Predicate<Overload> = pipe(Predicate.not(isCurried), Predicate.and(hasOneParameter), Predicate.and(requiresOneArgument), Predicate.and(Predicate.or(namesItsData, typesItsData)));

/**
 * Whether the overloads are one function that takes one argument, its data: a parameter named `self` or `collection`,
 * or one that is typed as a data type of the module (`Flag.optional(param: Flag<A>)`), and not as a bare type
 * parameter, which is the value a constructor wraps (`Effect.succeed(value: A)`).
 */
export const isUnary = (overloads: readonly Overload[]): boolean => {
  return Predicate.isTupleOf(overloads, 1) && isUnaryOverload(overloads[0]);
};

/**
 * Whether the overloads pair up as a `dual`: a data-last one that returns a function takes one required argument fewer
 * than a data-first one that returns none. Unlike {@link signatureThreshold} the data-last one may take no required
 * argument (`Runtime.makeRunMain(options?)`) or a rest parameter, since the pairing alone tells a `dual` from the
 * overloads of one call (`Schema.Class`), which return no function.
 */
const pairsUpAsDual = (overloads: readonly Overload[]): boolean => {
  const dataFirstCounts = Array.flatMap(overloads, (overload) => {
    return Array.filter([requiredCount(overload)], () => {
      return !isCurried(overload);
    });
  });

  return pipe(
    overloads,
    Array.filter(isCurried),
    Array.some((last) => {
      return Array.contains(dataFirstCounts, requiredCount(last) + 1);
    }),
  );
};

/**
 * Whether an overload returns a type literal whose call signatures pair up as a `dual` that takes its data first or
 * last, as `Option.containsWith(equivalence)` returns. A type literal of call signatures that only overload one call
 * (`Schema.Class`) is none.
 */
export const returnsDual = (overload: Overload): boolean => {
  return Option.exists(overload.returned, (type) => {
    return type.type === 'TSTypeLiteral' && pairsUpAsDual(overloadsOfType(type));
  });
};
