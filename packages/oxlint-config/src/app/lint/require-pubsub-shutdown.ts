import { Array, Function, Option, pipe, Predicate } from 'effect';
import { defineRule, type ESTree, type Variable } from 'vite-plus/lint/plugins';

import { holdsNode } from '../../shared/lib/child-nodes.ts';
import { ancestorsBelowProgram } from '../../shared/lib/node-ancestors.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';

/**
 * The constructors of a `PubSub`.
 */
const CONSTRUCTORS = ['PubSub.bounded', 'PubSub.dropping', 'PubSub.make', 'PubSub.sliding', 'PubSub.unbounded'];

/**
 * The functions that end a `PubSub` for its subscribers: at once, or with a last message.
 */
const RELEASES = ['PubSub.end', 'PubSub.endUnsafe', 'PubSub.shutdown'];

/**
 * Whether a node declares names a definition of the file is known by: a `const` or a function.
 */
const isNamedDeclaration = Predicate.or(isNodeOfType('VariableDeclarator'), isNodeOfType('FunctionDeclaration'));

/**
 * The module-level statement a node is in: the definition that makes a `PubSub` and has to release it.
 */
const definitionOf = (node: ESTree.Node): ESTree.Node => {
  return Option.getOrElse(Array.last(ancestorsBelowProgram(node)), Function.constant(node));
};

/**
 * Whether the definition a node is in ends a `PubSub`: it reads one of {@link RELEASES} anywhere, as the release of an
 * `Effect.acquireRelease` or in a finalizer.
 */
const isReleasedAround = (references: References, node: ESTree.Node): boolean => {
  return holdsNode(definitionOf(node), references.sourceCode.visitorKeys, (candidate) => {
    return isReferenceTo(references, candidate, RELEASES);
  });
};

/**
 * The places of the file that name the module-level `const` or function a node is in, such as the call of a helper that
 * makes a `PubSub`.
 */
const usesOfDefinition = (references: References, node: ESTree.Node): readonly ESTree.Node[] => {
  return pipe(
    ancestorsBelowProgram(node),
    Array.findLast(isNamedDeclaration),
    Option.map((declarator) => {
      return references.sourceCode.getDeclaredVariables(declarator);
    }),
    Option.getOrElse(Array.empty<Variable>),
    Array.flatMap((variable) => {
      return variable.references;
    }),
    Array.map(({ identifier }) => {
      return identifier;
    }),
  );
};

/**
 * Whether the file ends the `PubSub` a constructor makes: the definition around the constructor does, or one that names
 * that definition.
 */
const isReleased = (references: References, constructor: ESTree.Node): boolean => {
  return Array.some([constructor, ...usesOfDefinition(references, constructor)], (node) => {
    return isReleasedAround(references, node);
  });
};

/**
 * Requires the definition that makes a `PubSub` to end it. A `PubSub` holds no scope: when the layer or function that
 * made it closes its scope, the subscriptions stay open, and a stream that reads one neither ends nor fails, so its
 * consumer hangs. Effect asks to shut it down once the service is no longer needed. The rule asks only that the
 * module-level definition around the constructor, or one that names it, reads `PubSub.shutdown`, `PubSub.end` or
 * `PubSub.endUnsafe`, since the syntax tree cannot match a finalizer to one `PubSub` held in an object. A helper whose
 * caller in another file releases what it makes is reported; a `PubSub` made through an alias of the constructor
 * (`const open = PubSub.unbounded`) is not, since no rule that resolves names follows one. Tests make a `PubSub` for a
 * case, which ends with it.
 */
export const requirePubsubShutdown = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        if (!isReferenceTo(references, node.callee, CONSTRUCTORS) || isReleased(references, node)) {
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
        'Nothing here ends this `PubSub`, so a stream that reads it neither ends nor fails when its scope closes, and its consumer hangs. Make it with its release, `yield* Effect.acquireRelease(PubSub.unbounded<Message>(), PubSub.shutdown)`, or register `Effect.addFinalizer(() => PubSub.shutdown(messages))` where the order of the finalizers matters; `PubSub.end` ends it with a last message. A release in a definition of this file that names this one counts too; one in another file does not, so write it beside the constructor.',
    },
    type: 'problem',
  },
});
