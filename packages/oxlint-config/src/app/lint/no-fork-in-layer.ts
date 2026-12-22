import { Array, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { ancestorsBelowProgram } from '../../shared/lib/node-ancestors.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { isPipeCall } from '../../shared/lib/pipe-calls.ts';
import { isReferenceStartingWith, isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { providesOuterScope, serviceMethodAround } from '../../shared/lib/service-methods.ts';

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
 * Whether the fiber of a fork is its caller's, not the layer's, since a method of the service makes it: one of
 * `Effect.forkChild` ends with the fiber that calls the method, and one of `Effect.forkScoped` with the scope that
 * fiber runs in, unless the method provides another ({@link providesOuterScope}).
 */
const belongsToItsCaller = (references: References, fork: ESTree.Node): boolean => {
  return Option.exists(serviceMethodAround(references, fork), (method) => {
    if (isReferenceTo(references, fork, ['Effect.forkChild'])) {
      return true;
    }

    return isReferenceTo(references, fork, ['Effect.forkScoped']) && !providesOuterScope(references, method);
  });
};

/**
 * Bans forking a fiber in the body of a layer. Such a fiber is background work of the application: it lives as long as
 * the runtime, between and across requests, where work that reacts to an event runs in the request that causes it
 * instead. A fiber that belongs to a resource is allowed and is no background work: the function that opens the
 * resource (`makeConnection`, which reads a socket until its scope closes) forks it with `Effect.forkScoped`, and a
 * layer may call that function. The rule therefore reads only the layer's own body and does not follow a call out of
 * it, since the syntax tree cannot tell a resource's fiber from background work moved into a helper; that one is
 * caught in review.
 *
 * A method of the service the layer makes runs in the request that calls it, so it may fork with `Effect.forkChild`,
 * whose fiber ends with the caller's, and with `Effect.forkScoped`, whose fiber ends with the scope the caller runs it
 * in. It may not where the method provides the layer's scope or its captured context, or where the layer calls the
 * method itself. `Effect.forkDetach`, `Effect.forkIn` and a run of a fiber collection leave the fiber in the runtime
 * there too. Not followed, on purpose: a function taken out of its object (`const { onChange } = …`) and a step that
 * provides the scope under a name of its own (`const lasting = Scope.provide(scope)`).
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
        if (!isFork(references, node) || belongsToItsCaller(references, node)) {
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
