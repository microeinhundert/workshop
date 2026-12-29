import { Array, Option, pipe, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isInLayer } from '../../shared/lib/effect/layer-constructions.ts';
import { isLastingScope, providesLastingScope, readIdentifier } from '../../shared/lib/effect/outer-scopes.ts';
import { previousStep } from '../../shared/lib/effect/pipe-calls.ts';
import { callersFunctionAround } from '../../shared/lib/effect/service-methods.ts';
import { isNodeOfType, parentOfType } from '../../shared/lib/node-types.ts';
import { isReferenceStartingWith, isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';

/**
 * The functions that run an effect in a fiber of a fiber collection, which forks
 * it as `Effect.fork*` does, and the ones that return a function that does.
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
 * The scope a call of `Effect.forkIn` names: the first argument of a pipe
 * step, else the argument before its options, or the last one without them.
 */
const scopeOfFork = (references: References, call: ESTree.CallExpression): Option.Option<ESTree.Node> => {
  const { arguments: args } = call;

  if (Predicate.isTupleOfAtLeast(args, 3)) {
    return Array.get(args, 1);
  }

  const isBeforeOptions = Option.exists(Array.last(args), isNodeOfType('ObjectExpression'));

  if (isBeforeOptions || Option.isSome(previousStep(references, call))) {
    return Array.head(args);
  }

  return Array.last(args);
};

/**
 * Whether a fork of `Effect.forkIn` names a scope that ends with the caller or the call of the given function
 * ({@link isLastingScope}). The scope is a name or a member of one; any other expression is not told.
 */
const forksIntoPassingScope = (references: References, fork: ESTree.Node, fn: ESTree.Node): boolean => {
  if (!isReferenceTo(references, fork, ['Effect.forkIn'])) {
    return false;
  }

  return pipe(
    parentOfType(fork, 'CallExpression'),
    Option.flatMap((call) => {
      return scopeOfFork(references, call);
    }),
    Option.exists((scope) => {
      return Option.isSome(readIdentifier(scope)) && !isLastingScope(references, fn, scope);
    }),
  );
};

/**
 * Whether the fiber of a fork is its caller's, not the layer's, since a function that the callers of the service run
 * makes it: one of `Effect.forkChild` ends with the fiber that calls the function, one of `Effect.forkScoped` with the
 * scope that fiber runs in, unless the function provides one that lasts ({@link providesLastingScope}), and one of
 * `Effect.forkIn` with the scope it names ({@link forksIntoPassingScope}).
 */
const belongsToItsCaller = (references: References, fork: ESTree.Node): boolean => {
  return Option.exists(callersFunctionAround(references, fork), (fn) => {
    if (isReferenceTo(references, fork, ['Effect.forkChild']) || forksIntoPassingScope(references, fork, fn)) {
      return true;
    }

    return isReferenceTo(references, fork, ['Effect.forkScoped']) && !providesLastingScope(references, fn);
  });
};

/**
 * Bans forking a fiber in the body of a layer. Such a fiber is background work of the application: it
 * lives as long as the runtime, between and across requests, where work that reacts to an event runs in
 * the request that causes it instead. A fiber that belongs to a resource is allowed and is no background
 * work: the function that opens the resource (`makeConnection`, which reads a socket until its scope
 * closes) forks it with `Effect.forkScoped`, and a layer may call that function. The rule therefore
 * reads only the layer's own body and does not follow a call out of it, since the syntax tree cannot
 * tell a resource's fiber from background work moved into a helper; that one is caught in review.
 *
 * A method of the service the layer makes runs in the request that calls it, so it may fork with `Effect.forkChild`,
 * whose fiber ends with the caller's, with `Effect.forkScoped`, whose fiber ends with the scope the caller runs it in,
 * and with `Effect.forkIn` into a scope its caller passes or one it opens and closes. The method is written in the
 * object of the service or named there (`Jobs.of({ start })`), and a function of the layer that only its methods call
 * is as good as one. It may not where the scope is the layer's, also under a name of the method or in the captured
 * context, where it is one the method makes and never closes, or forks from one that lasts, or where the layer calls
 * the method itself. `Effect.forkDetach` and a run of a fiber collection leave the fiber in the runtime there too.
 *
 * Not followed, on purpose: a function taken out of its object (`const { onChange } = …`), a step that
 * provides the scope under a name of its own (`const lasting = Scope.provide(scope)`) or that forks into it
 * there with options that are a name too (`const start = Effect.forkIn(scope, options)`), a scope kept in a
 * `Ref`, what becomes of a scope that the method opens and hands to another function
 * (`Scope.addFinalizer(scope, …)`), and when the release of an `Effect.acquireRelease` runs, which closes a
 * scope only with the layer where the method provides the layer's. A fork into a scope that is no name
 * (`Effect.forkIn(job, Context.get(callers, Scope.Scope))`) is reported whoever's it is: bind the scope first.
 */
export const noForkInLayer = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      MemberExpression: (node) => {
        if (!isFork(references, node) || !isInLayer(references, node)) {
          return;
        }

        if (!belongsToItsCaller(references, node)) {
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
