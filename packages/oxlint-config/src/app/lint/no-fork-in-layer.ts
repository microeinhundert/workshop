import { Array, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isEffectFnCall } from '../../shared/lib/effect-fn-body.ts';
import { ancestorsBelowProgram } from '../../shared/lib/node-ancestors.ts';
import { isNodeOfType, isRuntimeFunction } from '../../shared/lib/node-types.ts';
import { isPipeCall } from '../../shared/lib/pipe-calls.ts';
import { isReferenceStartingWith, isReferenceTo, packageAndGlobalReferences, referencePath, type References } from '../../shared/lib/references.ts';

/**
 * The functions that run an effect in a fiber of a fiber collection, which forks it as `Effect.fork*` does, and the
 * ones that return a function that does.
 */
const FIBER_COLLECTION_RUNS = [
  'FiberHandle.makeRuntime',
  'FiberHandle.makeRuntimePromise',
  'FiberHandle.run',
  'FiberHandle.runtime',
  'FiberHandle.runtimePromise',
  'FiberMap.makeRuntime',
  'FiberMap.makeRuntimePromise',
  'FiberMap.run',
  'FiberMap.runtime',
  'FiberMap.runtimePromise',
  'FiberSet.makeRuntime',
  'FiberSet.makeRuntimePromise',
  'FiberSet.run',
  'FiberSet.runtime',
  'FiberSet.runtimePromise',
];

/**
 * The forks whose fiber ends with the fiber or the scope that makes them.
 */
const CALLER_BOUND_FORKS = ['Effect.forkChild', 'Effect.forkScoped'];

/**
 * The functions of Effect that take a service's value: those of `Layer` and `Context`, and the `of` of a service.
 */
const SERVICE_TAKER = /^(?:Context|Layer)\.|\.of$/u;

/**
 * Whether a node reads a fiber-forking function: one of `Effect`, such as `Effect.forkScoped`, or the `run`, `runtime`,
 * `runtimePromise`, `makeRuntime` or `makeRuntimePromise` of a `FiberSet`, `FiberMap` or `FiberHandle`.
 */
const isFork = (references: References, node: ESTree.Node): boolean => {
  return isReferenceStartingWith(references, node, 'Effect.fork') || isReferenceTo(references, node, FIBER_COLLECTION_RUNS);
};

/**
 * Whether a node is a call of a function of `Layer`, such as `Layer.effectDiscard(…)`.
 */
const isLayerCall = (references: References, node: ESTree.Node): boolean => {
  return node.type === 'CallExpression' && isReferenceStartingWith(references, node.callee, 'Layer.');
};

/**
 * Whether a node reads a function of `Layer` or calls one, as a step of a pipe does: `Layer.effectDiscard` or
 * `Layer.effect(Tag)`.
 */
const isLayerStep = (references: References, node: ESTree.Node): boolean => {
  return isReferenceStartingWith(references, node, 'Layer.') || isLayerCall(references, node);
};

/**
 * Whether a node is a pipe with a `Layer` step, as `Effect.forkScoped(work).pipe(Layer.effectDiscard)` is.
 */
const isPipeIntoLayer = (references: References, node: ESTree.Node): boolean => {
  return pipe(
    Option.liftPredicate(node, isNodeOfType('CallExpression')),
    Option.filter((call) => {
      return isPipeCall(references, call);
    }),
    Option.exists((call) => {
      return Array.some(call.arguments, (argument) => {
        return isLayerStep(references, argument);
      });
    }),
  );
};

/**
 * Whether a node is a call that constructs a layer: `Layer.effectDiscard(…)`, or a pipe with a `Layer` step.
 */
const isLayerConstruction = (references: References, node: ESTree.Node): boolean => {
  return isLayerCall(references, node) || isPipeIntoLayer(references, node);
};

/**
 * Whether an object literal holds the handlers of a function of Effect that the layer runs
 * (`Effect.matchEffect(effect, { onSuccess })`), not the methods of a service, which a function of `Layer` or
 * `Context`, a service's `of` or a `return` takes.
 */
const holdsHandlers = (references: References, { parent }: ESTree.ObjectExpression): boolean => {
  if (parent.type !== 'CallExpression') {
    return false;
  }

  return Option.exists(referencePath(references, parent.callee), (path) => {
    return !SERVICE_TAKER.test(path);
  });
};

/**
 * Whether a node is a method of a service: a function, or a call of `Effect.fn`, that an object literal holds, but for
 * the handlers of an effect ({@link holdsHandlers}).
 */
const isServiceMethod = (references: References, node: ESTree.Node): boolean => {
  if (node.type !== 'Property' || node.parent.type !== 'ObjectExpression') {
    return false;
  }

  if (holdsHandlers(references, node.parent)) {
    return false;
  }

  return isRuntimeFunction(node.value) || isEffectFnCall(references, node.value);
};

/**
 * Whether a fork ends with the call that makes it: `Effect.forkChild` or `Effect.forkScoped` in a method of the
 * service, which runs in the fiber and the scope of its caller.
 */
const endsWithItsCaller = (references: References, fork: ESTree.Node): boolean => {
  if (!isReferenceTo(references, fork, CALLER_BOUND_FORKS)) {
    return false;
  }

  return Array.some(ancestorsBelowProgram(fork), (ancestor) => {
    return isServiceMethod(references, ancestor);
  });
};

/**
 * Bans forking a fiber in the body of a layer. Such a fiber is background work of the application: it lives as long as
 * the runtime, between and across requests, where work that reacts to an event runs in the request that causes it
 * instead. A fiber that belongs to a resource is allowed and is no background work: the function that opens the
 * resource (`makeConnection`, which reads a socket until its scope closes) forks it with `Effect.forkScoped`, and a
 * layer may call that function. The rule therefore reads only the layer's own body and does not follow a call out of
 * it, since the syntax tree cannot tell a resource's fiber from background work moved into a helper; that one is
 * caught in review. A method of the service the layer makes runs in the request that calls it, so it may fork with
 * `Effect.forkChild` and `Effect.forkScoped`; `Effect.forkDetach`, `Effect.forkIn` and a run of a fiber collection
 * leave the fiber in the runtime there too.
 */
export const noForkInLayer = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    /**
     * Whether a node is a call that constructs a layer.
     */
    const constructsLayer = (node: ESTree.Node): boolean => {
      return isLayerConstruction(references, node);
    };

    return {
      MemberExpression: (node) => {
        if (!isFork(references, node) || endsWithItsCaller(references, node)) {
          return;
        }

        if (Array.some(ancestorsBelowProgram(node), constructsLayer)) {
          context.report({
            messageId: 'forkInLayer',
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow forking fibers inside layer construction, which leaves a background fiber in the runtime.',
    },
    messages: {
      forkInLayer:
        'A fiber forked while a layer is built runs for the lifetime of the runtime, outside every request. Do the work in the request that causes it. A fiber that serves a resource the layer owns (the reader of its connection) is forked by the function that opens the resource, in the resource’s scope, never in the layer.',
    },
    type: 'problem',
  },
});
