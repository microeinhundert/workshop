import { Array, Match, Option, pipe, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isFunctionLike } from '../../shared/lib/local-definitions.ts';
import { ancestorsBelowProgram } from '../../shared/lib/node-ancestors.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { pipeCall } from '../../shared/lib/pipe-calls.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { outermostTypedWrapper } from '../../shared/lib/typed-wrappers.ts';

/**
 * The functions that give an effect, a stream, a channel, a sink or a layer a context, a partial list of the ones the
 * Studio uses: others that take a context are not reported.
 */
const PROVIDERS = ['Effect.provide', 'Effect.provideContext', 'Stream.provide', 'Stream.provideContext', 'Channel.provide', 'Channel.provideContext', 'Sink.provideContext', 'Layer.succeedContext', 'Layer.syncContext', 'Layer.effectContext'];

/**
 * The providers that take a thunk returning the context instead of the context.
 */
const THUNK_PROVIDERS = ['Layer.syncContext'];

/**
 * The functions whose handler receives the result of the effect they are applied to, here the captured context:
 * `Effect.map`, `Effect.flatMap`, `Effect.andThen` and `Effect.tap` over an `Effect.context<…>()` capture. Other
 * handlers (`Effect.matchEffect`, `Effect.tapError`, …) are not followed. `Effect.contextWith` hands its handler the
 * context too and is checked on its own.
 */
const CONTEXT_HANDLERS = ['Effect.map', 'Effect.flatMap', 'Effect.andThen', 'Effect.tap'];

/**
 * Whether a node is a call of `Effect.context`, which reads the whole context of the running fiber.
 */
const isContextCapture = (references: References, node: ESTree.CallExpression): boolean => {
  return isReferenceTo(references, node.callee, ['Effect.context']);
};

/**
 * The node that binds the value of an expression: the expression's parent, or the parent of the `yield*` around it.
 */
const declaredBy = (parent: ESTree.Node): ESTree.Node => {
  return Match.value(parent).pipe(
    Match.when(
      {
        type: 'YieldExpression',
      },
      (yielded) => {
        return yielded.parent;
      },
    ),
    Match.orElse((other) => {
      return other;
    }),
  );
};

/**
 * The name a type refers to, when it is a plain reference to an identifier.
 */
const typeReferenceName = (type: ESTree.TSType): Option.Option<string> => {
  if (type.type !== 'TSTypeReference' || type.typeName.type !== 'Identifier') {
    return Option.none();
  }

  return Option.some(type.typeName.name);
};

/**
 * Whether a node is a function that declares a type parameter of the given name.
 */
const declaresTypeParameter = (name: string): Predicate.Predicate<ESTree.Node> => {
  return (node) => {
    return (
      isFunctionLike(node) &&
      Array.some(node.typeParameters?.params ?? [], (parameter) => {
        return parameter.name.name === name;
      })
    );
  };
};

/**
 * Whether a capture names a type parameter of an enclosing function, as `Effect.context<Requirements>()`: a type
 * parameter names no keys, so there is nothing to pick and the rule accepts the capture being re-provided whole. At
 * runtime the whole context of the capturing fiber is still provided, scope and loggers included.
 */
const isGenericCapture = (capture: ESTree.CallExpression): boolean => {
  return pipe(
    capture.typeArguments?.params ?? [],
    Array.head,
    Option.flatMap(typeReferenceName),
    Option.exists((name) => {
      return Array.some(ancestorsBelowProgram(capture), declaresTypeParameter(name));
    }),
  );
};

/**
 * The declarator a capture is bound by, as `const services = yield* Effect.context<…>()` or `const services = …`.
 */
const bindingOf = (capture: ESTree.CallExpression): Option.Option<ESTree.VariableDeclarator> => {
  const { parent } = capture;
  const bound = declaredBy(parent);

  if (bound.type !== 'VariableDeclarator' || bound.id.type !== 'Identifier') {
    return Option.none();
  }

  return Option.some(bound);
};

/**
 * Whether a node is one of the arguments of a call.
 */
const isArgumentOf = (call: ESTree.CallExpression, node: ESTree.Node): boolean => {
  return Array.some(call.arguments, (argument) => {
    return argument === node;
  });
};

/**
 * Whether an arrow is the thunk argument of a provider that takes one.
 */
const isProvidedThunk = (references: References, arrow: ESTree.ArrowFunctionExpression): boolean => {
  const { parent } = arrow;

  if (Predicate.isNull(parent) || parent.type !== 'CallExpression') {
    return false;
  }

  return isReferenceTo(references, parent.callee, THUNK_PROVIDERS) && isArgumentOf(parent, arrow);
};

/**
 * Whether a node is an argument of a call to a provider, or the returned expression of the thunk a provider takes
 * (`Layer.syncContext(() => context)`), also through a type assertion or `satisfies` (`Effect.provide(context as
 * never)`).
 */
const isProvidedNode = (references: References, node: ESTree.Node): boolean => {
  const provided = outermostTypedWrapper(node);
  const { parent } = provided;

  if (Predicate.isNull(parent)) {
    return false;
  }

  if (parent.type === 'ArrowFunctionExpression' && parent.body === provided) {
    return isProvidedThunk(references, parent);
  }

  return Option.exists(Option.liftPredicate(parent, isNodeOfType('CallExpression')), (call) => {
    return isReferenceTo(references, call.callee, PROVIDERS) && isArgumentOf(call, provided);
  });
};

/**
 * Whether any reference of the variables a node declares is given to a provider, whole.
 */
const isProvidedWhole = (references: References, declaring: ESTree.Node, name: string): boolean => {
  return pipe(
    references.sourceCode.getDeclaredVariables(declaring),
    Array.filter((variable) => {
      return variable.name === name;
    }),
    Array.flatMap((variable) => {
      return variable.references;
    }),
    Array.some((reference) => {
      return isProvidedNode(references, reference.identifier);
    }),
  );
};

/**
 * Whether a function's first parameter is given to a provider, whole.
 */
const isFirstParameterProvided = (references: References, handler: ESTree.Node | undefined): boolean => {
  if (handler?.type !== 'ArrowFunctionExpression' && handler?.type !== 'FunctionExpression') {
    return false;
  }

  return Option.exists(Array.head(handler.params), (parameter) => {
    return parameter.type === 'Identifier' && isProvidedWhole(references, handler, parameter.name);
  });
};

/**
 * The handler of a call of `Effect.map`, `Effect.flatMap`, `Effect.andThen` or `Effect.tap`, given at the position its first argument is not the
 * context.
 */
const handlerOf = (references: References, call: ESTree.Node | undefined, position: number): ESTree.Node | undefined => {
  if (call?.type !== 'CallExpression' || !isReferenceTo(references, call.callee, CONTEXT_HANDLERS)) {
    return undefined;
  }

  return call.arguments[position];
};

/**
 * The handler of the first step of a pipe that starts from a capture, `Effect.map(handler)` of both
 * `capture.pipe(…)` and `pipe(capture, …)`; later steps receive what the earlier ones made of it.
 */
const pipedHandler = (references: References, capture: ESTree.CallExpression, call: ESTree.Node | null): ESTree.Node | undefined => {
  return pipe(
    Option.fromNullishOr(call),
    Option.filter(isNodeOfType('CallExpression')),
    Option.flatMap((piping) => {
      return pipeCall(references, piping);
    }),
    Option.filter(({ value }) => {
      return value === capture;
    }),
    Option.flatMap(({ steps }) => {
      return Array.head(steps);
    }),
    Option.flatMap((step) => {
      return Option.fromNullishOr(handlerOf(references, step, 0));
    }),
    Option.getOrUndefined,
  );
};

/**
 * The handlers a capture is given to: the second argument of `Effect.map(capture, handler)` and the handler of the
 * first step of `capture.pipe(…)` or `pipe(capture, …)`.
 */
const handlersOver = (references: References, capture: ESTree.CallExpression): readonly (ESTree.Node | undefined)[] => {
  const { parent } = capture;

  if (Predicate.isNull(parent)) {
    return [];
  }

  if (parent.type === 'CallExpression' && parent.arguments[0] === capture) {
    return [handlerOf(references, parent, 1), pipedHandler(references, capture, parent)];
  }

  if (parent.type === 'MemberExpression' && parent.object === capture) {
    return [pipedHandler(references, capture, parent.parent)];
  }

  return [];
};

/**
 * Whether a capture reaches a provider whole: bound by a variable that is provided, given to a handler of
 * `Effect.map`, `Effect.flatMap`, `Effect.andThen` or `Effect.tap` that provides its parameter, or yielded directly into a provider's arguments.
 */
const isCaptureProvided = (references: References, capture: ESTree.CallExpression): boolean => {
  const { parent } = capture;

  if (isProvidedNode(references, capture) || (parent.type === 'YieldExpression' && isProvidedNode(references, parent))) {
    return true;
  }

  const bound = bindingOf(capture);

  const boundProvided = Option.exists(bound, (declarator) => {
    return declarator.id.type === 'Identifier' && isProvidedWhole(references, declarator, declarator.id.name);
  });

  if (boundProvided) {
    return true;
  }

  return Array.some(handlersOver(references, capture), (handler) => {
    return isFirstParameterProvided(references, handler);
  });
};

/**
 * Whether a call is `Effect.contextWith(handler)` whose handler provides its context parameter.
 */
const isContextWithProvided = (references: References, node: ESTree.CallExpression): boolean => {
  return isReferenceTo(references, node.callee, ['Effect.contextWith']) && isFirstParameterProvided(references, node.arguments[0]);
};

/**
 * Reports an `Effect.context<…>()` capture that is provided over an effect, a stream, a channel or a layer as it
 * is, whether through a variable, through the handler parameter of `Effect.map`, `Effect.flatMap`,
 * `Effect.andThen`, `Effect.tap` or `Effect.contextWith` (applied directly, as the first step of `capture.pipe(…)` or
 * of `pipe(capture, …)`), given or yielded straight into the provider, or returned as the expression body of the
 * arrow a thunk provider takes (`Layer.syncContext(() => context)`), also through a type assertion or `satisfies`. The capture holds the whole context of the running
 * fiber, whatever its type argument says: its scope, parent span, log annotations, loggers and every service of the
 * platform; providing it re-provides all of that. `Context.pick` narrows it to the services the effect needs.
 * A capture typed by a type parameter is exempt, because it names no services to pick (`isGenericCapture`); a
 * `contextWith` handler typed by a type parameter is still reported. The rule does not follow a thunk with a block
 * body (`() => { return context; }`), other handlers, later steps of a pipe or a context that leaves the function to be
 * provided elsewhere.
 */
export const pickCapturedContext = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        const whole = isContextCapture(references, node) ? !isGenericCapture(node) && isCaptureProvided(references, node) : isContextWithProvided(references, node);

        if (!whole) {
          return;
        }

        context.report({
          messageId: 'pickCapturedContext',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow providing a whole captured context; narrow it to the services the effect needs with Context.pick.',
    },
    messages: {
      pickCapturedContext: 'This captures the whole context, which the provider then re-provides: the scope and services of the capturing fiber. Narrow it: `Effect.map(Effect.context<Services>(), Context.pick(ServiceA, ServiceB))`.',
    },
    type: 'problem',
  },
});
