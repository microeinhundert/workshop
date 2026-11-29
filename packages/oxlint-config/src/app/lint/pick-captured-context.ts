import { Array, Match, Option, pipe, Predicate } from 'effect';
import { defineRule, type ESTree, type SourceCode } from 'vite-plus/lint/plugins';

import { isFunctionLike } from '../../shared/lib/local-definitions.ts';
import { ancestorsBelowProgram } from '../../shared/lib/node-ancestors.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { isQualifiedMember, qualifiedMemberName } from '../../shared/lib/qualified-member.ts';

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
const isContextCapture = (node: ESTree.CallExpression): boolean => {
  return Option.exists(qualifiedMemberName(node.callee), (name) => {
    return name === 'Effect.context';
  });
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
const isProvidedThunk = (arrow: ESTree.ArrowFunctionExpression): boolean => {
  const { parent } = arrow;

  if (Predicate.isNull(parent) || parent.type !== 'CallExpression') {
    return false;
  }

  return isQualifiedMember(parent.callee, THUNK_PROVIDERS) && isArgumentOf(parent, arrow);
};

/**
 * Whether a node is an argument of a call to a provider, or the returned expression of the thunk a provider takes
 * (`Layer.syncContext(() => context)`).
 */
const isProvidedNode = (node: ESTree.Node): boolean => {
  const { parent } = node;

  if (Predicate.isNull(parent)) {
    return false;
  }

  if (parent.type === 'ArrowFunctionExpression' && parent.body === node) {
    return isProvidedThunk(parent);
  }

  return Option.exists(Option.liftPredicate(parent, isNodeOfType('CallExpression')), (call) => {
    return isQualifiedMember(call.callee, PROVIDERS) && isArgumentOf(call, node);
  });
};

/**
 * Whether any reference of the variables a node declares is given to a provider, whole.
 */
const isProvidedWhole = (sourceCode: SourceCode, declaring: ESTree.Node, name: string): boolean => {
  return Array.some(sourceCode.getDeclaredVariables(declaring), (variable) => {
    return (
      variable.name === name &&
      Array.some(variable.references, (reference) => {
        return isProvidedNode(reference.identifier);
      })
    );
  });
};

/**
 * Whether a function's first parameter is given to a provider, whole.
 */
const isFirstParameterProvided = (sourceCode: SourceCode, handler: ESTree.Node | undefined): boolean => {
  if (handler?.type !== 'ArrowFunctionExpression' && handler?.type !== 'FunctionExpression') {
    return false;
  }

  return Option.exists(Array.head(handler.params), (parameter) => {
    return parameter.type === 'Identifier' && isProvidedWhole(sourceCode, handler, parameter.name);
  });
};

/**
 * The handler of a call of `Effect.map`, `Effect.flatMap`, `Effect.andThen` or `Effect.tap`, given at the position its first argument is not the
 * context.
 */
const handlerOf = (call: ESTree.Node | undefined, position: number): ESTree.Node | undefined => {
  if (call?.type !== 'CallExpression' || !isQualifiedMember(call.callee, CONTEXT_HANDLERS)) {
    return undefined;
  }

  return call.arguments[position];
};

/**
 * The handlers a capture is given to: the second argument of `Effect.map(capture, handler)` and the first step
 * `Effect.map(handler)` of `capture.pipe(…)`; later steps receive what the earlier ones made of it.
 */
const handlersOver = (capture: ESTree.CallExpression): readonly (ESTree.Node | undefined)[] => {
  const { parent } = capture;

  if (Predicate.isNull(parent)) {
    return [];
  }

  if (parent.type === 'CallExpression' && parent.arguments[0] === capture) {
    return [handlerOf(parent, 1)];
  }

  if (parent.type === 'MemberExpression' && parent.object === capture && parent.parent?.type === 'CallExpression') {
    return [handlerOf(parent.parent.arguments[0], 0)];
  }

  return [];
};

/**
 * Whether a capture reaches a provider whole: bound by a variable that is provided, given to a handler of
 * `Effect.map`, `Effect.flatMap`, `Effect.andThen` or `Effect.tap` that provides its parameter, or yielded directly into a provider's arguments.
 */
const isCaptureProvided = (sourceCode: SourceCode, capture: ESTree.CallExpression): boolean => {
  const { parent } = capture;

  if (isProvidedNode(capture) || (parent.type === 'YieldExpression' && isProvidedNode(parent))) {
    return true;
  }

  const bound = bindingOf(capture);

  const boundProvided = Option.exists(bound, (declarator) => {
    return declarator.id.type === 'Identifier' && isProvidedWhole(sourceCode, declarator, declarator.id.name);
  });

  if (boundProvided) {
    return true;
  }

  return Array.some(handlersOver(capture), (handler) => {
    return isFirstParameterProvided(sourceCode, handler);
  });
};

/**
 * Whether a call is `Effect.contextWith(handler)` whose handler provides its context parameter.
 */
const isContextWithProvided = (sourceCode: SourceCode, node: ESTree.CallExpression): boolean => {
  return isQualifiedMember(node.callee, ['Effect.contextWith']) && isFirstParameterProvided(sourceCode, node.arguments[0]);
};

/**
 * Reports an `Effect.context<…>()` capture that is provided over an effect, a stream, a channel or a layer as it
 * is, whether through a variable, through the handler parameter of `Effect.map`, `Effect.flatMap`,
 * `Effect.andThen`, `Effect.tap` or `Effect.contextWith`, given or yielded straight into the provider, or returned as
 * the expression body of the arrow a thunk provider takes (`Layer.syncContext(() => context)`). The capture holds the whole context of the running
 * fiber, whatever its type argument says: its scope, parent span, log annotations, loggers and every service of the
 * platform; providing it re-provides all of that. `Context.pick` narrows it to the services the effect needs.
 * A capture typed by a type parameter is exempt, because it names no services to pick (`isGenericCapture`); a
 * `contextWith` handler typed by a type parameter is still reported. The rule does not follow a thunk with a block
 * body (`() => { return context; }`), other handlers, later steps of a pipe, the function form `pipe(Effect.context<X>(), Effect.map(…))` or a context that leaves the function
 * to be provided elsewhere.
 */
export const pickCapturedContext = defineRule({
  create: (context) => {
    return {
      CallExpression: (node) => {
        const whole = isContextCapture(node) ? !isGenericCapture(node) && isCaptureProvided(context.sourceCode, node) : isContextWithProvided(context.sourceCode, node);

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
