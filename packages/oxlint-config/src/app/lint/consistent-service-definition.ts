import { Array, Function, Match, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isIdentifierNamed } from '../../shared/lib/identifier-named.ts';
import { isQualifiedMember } from '../../shared/lib/qualified-member.ts';

/**
 * The problem a service definition has, as the message id that explains it.
 */
type DefinitionProblem = 'inlineContract' | 'missingMake' | 'successOfMake';

/**
 * The `Context.Service<…>()` call a service class definition starts with, when a call completes one.
 */
const serviceTypeCall = (call: ESTree.CallExpression): Option.Option<ESTree.CallExpression> => {
  const { callee } = call;

  if (callee.type !== 'CallExpression' || !isQualifiedMember(callee.callee, ['Context.Service'])) {
    return Option.none();
  }

  return Option.some(callee);
};

/**
 * Whether an options argument passes a `make` property.
 */
const passesMake = (options: ESTree.Node | undefined): boolean => {
  return Match.value(options).pipe(
    Match.discriminator('type')('ObjectExpression', (object) => {
      return Array.some(object.properties, (property) => {
        return property.type === 'Property' && isIdentifierNamed(property.key, 'make');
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
 * The problem with the shape a service names explicitly: it is a named interface or type, never an inline object
 * type or the success of its own `make`.
 */
const namedContractProblem = (contract: ESTree.TSType): Option.Option<DefinitionProblem> => {
  if (isEffectSuccess(contract)) {
    return Option.some('successOfMake');
  }

  return Match.value(contract).pipe(Match.discriminator('type')('TSTypeReference', Option.none<DefinitionProblem>), Match.orElse(Function.constant(Option.some<DefinitionProblem>('inlineContract'))));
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

  if (parameters.length === 1 && !passesMake(call.arguments[1])) {
    return Option.some('missingMake');
  }

  return Option.none();
};

/**
 * Keeps every service defined one way: a service the module implements infers its shape from the `make` it passes
 * (`Context.Service<Self>()(id, { make })`), and a port or a value provided from outside names its shape with an
 * interface (`Context.Service<Self, Port>()(id)`).
 */
export const consistentServiceDefinition = defineRule({
  create: (context) => {
    return {
      CallExpression: (node) => {
        const problem = Option.flatMap(serviceTypeCall(node), (typeCall) => {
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
      successOfMake: 'Pass `make` to the service instead of restating its success: `Context.Service<Self>()(id, { make })`, with `static readonly layer = Layer.effect(this, this.make)`.',
    },
    type: 'suggestion',
  },
});
