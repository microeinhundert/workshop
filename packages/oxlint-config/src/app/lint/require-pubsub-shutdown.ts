import { Array, Function, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { holdsNode } from '../../shared/lib/child-nodes.ts';
import { ancestorsBelowProgram } from '../../shared/lib/node-ancestors.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';

/**
 * The constructors of a `PubSub`.
 */
const CONSTRUCTORS = ['PubSub.bounded', 'PubSub.dropping', 'PubSub.sliding', 'PubSub.unbounded'];

/**
 * The function that shuts a `PubSub` down.
 */
const SHUTDOWN = ['PubSub.shutdown'];

/**
 * The module-level statement a node is in: the definition that makes a `PubSub` and has to release it.
 */
const definitionOf = (node: ESTree.Node): ESTree.Node => {
  return Option.getOrElse(Array.last(ancestorsBelowProgram(node)), Function.constant(node));
};

/**
 * Whether the definition a node is in shuts a `PubSub` down: it reads `PubSub.shutdown` anywhere, as the release of an
 * `Effect.acquireRelease` or in a finalizer.
 */
const isShutDown = (references: References, node: ESTree.Node): boolean => {
  return holdsNode(definitionOf(node), references.sourceCode.visitorKeys, (candidate) => {
    return isReferenceTo(references, candidate, SHUTDOWN);
  });
};

/**
 * Requires the definition that makes a `PubSub` to shut it down. A `PubSub` holds no scope: when the layer or function
 * that made it closes its scope, the subscriptions stay open, and a stream that reads one neither ends nor fails, so
 * its consumer hangs. Effect asks to shut it down once the service is no longer needed. The rule asks only that the
 * module-level definition around the constructor reads `PubSub.shutdown`, since the syntax tree cannot match a
 * finalizer to one `PubSub` held in an object. Tests make a `PubSub` for a case, which ends with it.
 */
export const requirePubsubShutdown = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        if (!isReferenceTo(references, node.callee, CONSTRUCTORS) || isShutDown(references, node)) {
          return;
        }

        context.report({
          messageId: 'neverShutDown',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require the definition that makes a PubSub to shut it down, so that its subscribers end with its scope.',
    },
    messages: {
      neverShutDown:
        'Nothing here shuts this `PubSub` down, so a stream that reads it neither ends nor fails when its scope closes, and its consumer hangs. Make it with its release, `yield* Effect.acquireRelease(PubSub.unbounded<Message>(), PubSub.shutdown)`, or register `Effect.addFinalizer(() => PubSub.shutdown(messages))` where the order of the finalizers matters.',
    },
    type: 'problem',
  },
});
