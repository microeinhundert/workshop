import { Array, Match, Option, pipe, Predicate } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { annotatedReturnType } from '../../shared/lib/function-signatures.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, packageReferences, type References, typeReferences } from '../../shared/lib/references.ts';
import { returnedExpressions } from '../../shared/lib/returned-expressions.ts';
import { unwrapTypedExpression } from '../../shared/lib/typed-wrappers.ts';

/**
 * Calls whose last argument is the value of the service their key names.
 */
const SERVICE_VALUE_CALLS = ['Context.add', 'Context.make', 'Effect.provideService', 'Layer.succeed'];

/**
 * Calls whose last argument is a function returning the value of the service their key names.
 */
const SERVICE_THUNK_CALLS = ['Layer.sync'];

/**
 * Calls whose last argument is an effect that succeeds with the value of the service their key names.
 */
const SERVICE_EFFECT_CALLS = ['Layer.effect'];

/**
 * The constructor a call names and the service value it gives: the last of
 * several arguments (`Layer.succeed(Service, value)`), or the argument of
 * the call a one-argument call returns (`Layer.succeed(Service)(value)`).
 */
interface ServiceCall {
  readonly callee: ESTree.Node;
  readonly value: ESTree.Node;
}

/**
 * The value a statement returns, or none when it is not a `return` statement with an argument.
 */
const returnedValue = (statement: ESTree.Directive | ESTree.Statement): Option.Option<ESTree.Expression> => {
  return Match.value(statement).pipe(
    Match.discriminator('type')('ReturnStatement', (returned) => {
      return Option.fromNullishOr(returned.argument);
    }),
    Match.orElse(Option.none<ESTree.Expression>),
  );
};

/**
 * The object literal an expression is, also inside a type assertion or `satisfies` (`{ … } satisfies Shape`).
 */
const objectLiteral = (expression: ESTree.Node): Option.Option<ESTree.ObjectExpression> => {
  return Match.value(expression).pipe(
    Match.discriminator('type')('ObjectExpression', Option.some<ESTree.ObjectExpression>),
    Match.discriminator('type')('ParenthesizedExpression', 'TSAsExpression', 'TSNonNullExpression', 'TSSatisfiesExpression', 'TSTypeAssertion', (wrapper) => {
      return objectLiteral(unwrapTypedExpression(wrapper));
    }),
    Match.orElse(Option.none<ESTree.ObjectExpression>),
  );
};

/**
 * The object literal a function body returns, from an expression body or the `return` statement that ends a block.
 */
const bodyLiteral = (body: ESTree.Expression | ESTree.FunctionBody): Option.Option<ESTree.ObjectExpression> => {
  return Match.value(body).pipe(
    Match.discriminator('type')('BlockStatement', (block) => {
      return pipe(block.body, Array.last, Option.flatMap(returnedValue), Option.flatMap(objectLiteral));
    }),
    Match.orElse(objectLiteral),
  );
};

/**
 * The object literal a function returns, from an expression body or the `return` statement that ends its block.
 */
const returnedLiteral = (node: ESTree.Node): Option.Option<ESTree.ObjectExpression> => {
  if (node.type !== 'ArrowFunctionExpression' && node.type !== 'FunctionExpression') {
    return Option.none();
  }

  return Option.flatMap(Option.fromNullishOr(node.body), bodyLiteral);
};

/**
 * The object literal an `Effect.gen` effect succeeds with: what its generator function returns last.
 */
const generatedLiteral = (references: References, effect: ESTree.Node): Option.Option<ESTree.ObjectExpression> => {
  return pipe(
    Option.liftPredicate(effect, isNodeOfType('CallExpression')),
    Option.filter((call) => {
      return isReferenceTo(references, call.callee, ['Effect.gen']);
    }),
    Option.flatMap((call) => {
      return Array.last(call.arguments);
    }),
    Option.flatMap(returnedLiteral),
  );
};

/**
 * The curried form of a call, `Layer.succeed(Service)(value)`: the constructor
 * the one-argument call names and the value the returned function takes.
 */
const curriedServiceCall = (call: ESTree.CallExpression): Option.Option<ServiceCall> => {
  return pipe(
    Option.liftPredicate(call.callee, isNodeOfType('CallExpression')),
    Option.filter(({ arguments: keys }) => {
      return Predicate.isTupleOf(keys, 1);
    }),
    Option.flatMap(({ callee }) => {
      return Option.map(Array.head(call.arguments), (value) => {
        return {
          callee,
          value,
        };
      });
    }),
  );
};

/**
 * The constructor a call names and the service value it gives, in the full or the curried form.
 */
const serviceCall = (call: ESTree.CallExpression): Option.Option<ServiceCall> => {
  const value = Option.filter(Array.last(call.arguments), () => {
    return Predicate.isTupleOfAtLeast(call.arguments, 2);
  });

  return Option.match(value, {
    onNone: () => {
      return curriedServiceCall(call);
    },
    onSome: (given) => {
      return Option.some({
        callee: call.callee,
        value: given,
      });
    },
  });
};

/**
 * The object literal a call passes as its service value: directly, as the result of
 * its last-argument function or as the success of its last-argument `Effect.gen`.
 */
const literalServiceValue = (references: References, call: ESTree.CallExpression): Option.Option<ESTree.ObjectExpression> => {
  return Option.flatMap(serviceCall(call), ({ callee, value }) => {
    if (isReferenceTo(references, callee, SERVICE_VALUE_CALLS)) {
      return objectLiteral(value);
    }

    if (isReferenceTo(references, callee, SERVICE_THUNK_CALLS)) {
      return returnedLiteral(value);
    }

    if (isReferenceTo(references, callee, SERVICE_EFFECT_CALLS)) {
      return generatedLiteral(references, value);
    }

    return Option.none();
  });
};

/**
 * The services of Effect whose type and key share a name, by the type a function is annotated with.
 */
const SERVICE_TYPES = ['FileSystem.FileSystem', 'HttpClient.HttpClient', 'KeyValueStore.KeyValueStore', 'Path.Path', 'Stdio.Stdio', 'Terminal.Terminal'];

/**
 * The packages that export those services.
 */
const SERVICE_PACKAGES = ['effect', 'effect/http', 'effect/persistence'];

/**
 * Whether a type annotation names a service of Effect.
 */
const isServiceType = (references: References, type: ESTree.TSType): type is ESTree.TSTypeReference => {
  return type.type === 'TSTypeReference' && isReferenceTo(references, type.typeName, SERVICE_TYPES);
};

/**
 * The object literals a function annotated with a service of Effect returns.
 */
const returnedServices = ({ sourceCode }: Context, fn: ESTree.Node): readonly ESTree.ObjectExpression[] => {
  const references = typeReferences(packageReferences(sourceCode, ...SERVICE_PACKAGES));

  const returnsService = Option.exists(annotatedReturnType(fn), (type) => {
    return isServiceType(references, type);
  });

  if (!returnsService) {
    return [];
  }

  return pipe(returnedExpressions(sourceCode, fn), Array.map(objectLiteral), Array.getSomes);
};

/**
 * Requires a service value written as an object literal to be wrapped in `Service.of({ … })`, as Effect's service
 * guide does, so the literal is checked against the service's shape where it is written. The literal may be given
 * directly or through `satisfies` or a type assertion, returned by the thunk of `Layer.sync` or by the generator of the
 * `Effect.gen` that `Layer.effect` takes, and the constructor may be curried (`Layer.succeed(Service)({ … })`). A
 * function annotated with a service of Effect (`(): FileSystem.FileSystem`) returns one the same way.
 */
export const requireServiceOf = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    /**
     * Reports each object literal that is a service value.
     */
    const report = (literals: readonly ESTree.ObjectExpression[]) => {
      Array.forEach(literals, (node) => {
        context.report({
          messageId: 'serviceOf',
          node,
        });
      });
    };

    /**
     * Reports the object literals a function returns as a service of Effect.
     */
    const checkFunction = (fn: ESTree.Node) => {
      report(returnedServices(context, fn));
    };

    return {
      ArrowFunctionExpression: checkFunction,
      CallExpression: (node) => {
        report(Option.toArray(literalServiceValue(references, node)));
      },
      FunctionDeclaration: checkFunction,
      FunctionExpression: checkFunction,
    };
  },
  meta: {
    docs: {
      description: 'Require Service.of around a service value written as an object literal.',
    },
    messages: {
      serviceOf: 'Wrap this service value in `Service.of({ … })`, so it is checked against the shape of the service it implements.',
    },
    type: 'suggestion',
  },
});
