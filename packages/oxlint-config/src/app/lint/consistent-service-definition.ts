import { Array, Function, Match, Option, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { serviceTypeCall } from '../../shared/lib/effect/service-class.ts';
import { isIdentifierNamed } from '../../shared/lib/identifier-name.ts';
import { packageAndGlobalReferences } from '../../shared/lib/references.ts';
import { staticKeyName } from '../../shared/lib/static-name.ts';

/**
 * The problem a service definition has, as the message id that explains it.
 */
type DefinitionProblem = 'inlineContract' | 'missingMake' | 'successOfMake';

/**
 * Whether an options argument passes a `make` property.
 */
const passesMake = (options: ESTree.Node | undefined): boolean => {
  return Match.value(options).pipe(
    Match.discriminator('type')('ObjectExpression', (object) => {
      return Array.some(object.properties, (property) => {
        return property.type === 'Property' && Option.contains(staticKeyName(property), 'make');
      });
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a type name is the qualified name `Effect.Success`.
 */
const isEffectSuccessName = (name: ESTree.TSTypeName): boolean => {
  return Match.value(name).pipe(
    Match.discriminator('type')('TSQualifiedName', ({ left, right }) => {
      return isIdentifierNamed(left, 'Effect') && isIdentifierNamed(right, 'Success');
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a type is `Effect.Success<…>`, the result of an effect restated as a service shape.
 */
const isEffectSuccess = (type: ESTree.TSType): boolean => {
  return type.type === 'TSTypeReference' && isEffectSuccessName(type.typeName);
};

/**
 * The type a `Readonly<…>` reference wraps, or none for any other type.
 */
const readonlyWrapped = (type: ESTree.TSType): Option.Option<ESTree.TSType> => {
  return Match.value(type).pipe(
    Match.discriminator('type')('TSTypeReference', ({ typeArguments, typeName }) => {
      return Option.filter(Array.get(typeArguments?.params ?? [], 0), () => {
        return isIdentifierNamed(typeName, 'Readonly');
      });
    }),
    Match.orElse(Option.none<ESTree.TSType>),
  );
};

/**
 * The problem with the shape a service names explicitly: it is a named interface or type, never an inline object
 * type or the success of its own `make`, also not inside `Readonly<…>`.
 */
const namedContractProblem = (contract: ESTree.TSType): Option.Option<DefinitionProblem> => {
  if (isEffectSuccess(contract)) {
    return Option.some('successOfMake');
  }

  return Option.match(readonlyWrapped(contract), {
    onNone: () => {
      return Match.value(contract).pipe(Match.discriminator('type')('TSTypeReference', Option.none<DefinitionProblem>), Match.orElse(Function.constant(Option.some<DefinitionProblem>('inlineContract'))));
    },
    onSome: namedContractProblem,
  });
};

/**
 * The problem with a service definition: one that names only itself must infer its shape from a `make` it passes.
 */
const definitionProblem = (call: ESTree.CallExpression, typeCall: ESTree.CallExpression): Option.Option<DefinitionProblem> => {
  const parameters = typeCall.typeArguments?.params ?? [];
  const contract = Array.get(parameters, 1);

  if (Option.isSome(contract)) {
    return namedContractProblem(contract.value);
  }

  if (Predicate.isTupleOf(parameters, 1) && !passesMake(call.arguments[1])) {
    return Option.some('missingMake');
  }

  return Option.none();
};

/**
 * Keeps every service defined one way: a service the module implements infers its shape from the
 * `make` it passes (`Context.Service<Self>()(id, { make })`), and a port or a value provided
 * from outside names its shape with an interface (`Context.Service<Self, Port>()(id)`).
 */
export const consistentServiceDefinition = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        const problem = Option.flatMap(serviceTypeCall(references, node), (typeCall) => {
          return definitionProblem(node, typeCall);
        });

        if (Option.isNone(problem)) {
          return;
        }

        context.report({
          messageId: problem.value,
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require services to infer their shape from make or to name it with an interface.',
    },
    messages: {
      inlineContract: 'Name the shape of this service with an interface (`Context.Service<Self, Port>()(id)`), or pass the `make` that implements it and let the shape be inferred.',
      missingMake: 'A service that names only itself must pass the `make` that implements it: `Context.Service<Self>()(id, { make })`.',
      successOfMake:
        'Pass `make` to the service instead of restating its success: `Context.Service<Self>()(id, { make })`, with `static readonly layerNoDeps = Layer.effect(this, this.make)` while `make` still requires other services, and `static readonly layer` once it requires none.',
    },
    type: 'suggestion',
  },
});
