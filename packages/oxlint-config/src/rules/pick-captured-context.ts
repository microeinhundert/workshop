import { Array, Match, Option, Predicate } from 'effect';
import { defineRule, type ESTree, type SourceCode } from 'vite-plus/lint/plugins';

import { isQualifiedMember, qualifiedMemberName } from '../shared/qualified-member.ts';

/**
 * The functions that give an effect a context.
 */
const PROVIDERS = ['Effect.provide', 'Effect.provideContext'];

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
 * Whether an identifier is an argument of a call to `Effect.provide` or `Effect.provideContext`.
 */
const isProvided = (identifier: ESTree.Node): boolean => {
  const { parent } = identifier;

  if (Predicate.isNull(parent) || parent.type !== 'CallExpression') {
    return false;
  }

  return (
    isQualifiedMember(parent.callee, PROVIDERS) &&
    Array.some(parent.arguments, (argument) => {
      return argument === identifier;
    })
  );
};

/**
 * Whether the variable a declarator binds is given to an effect as its context, whole.
 */
const isProvidedWhole = (sourceCode: SourceCode, declarator: ESTree.VariableDeclarator): boolean => {
  return Array.some(sourceCode.getDeclaredVariables(declarator), (variable) => {
    return Array.some(variable.references, (reference) => {
      return isProvided(reference.identifier);
    });
  });
};

/**
 * Reports an `Effect.context<…>()` capture that is provided over an effect as it is. The capture holds the whole
 * context of the fiber that built the layer or ran the code, including the scope of a layer's build and every service
 * of the platform; providing it re-provides all of that. `Context.pick` narrows it to the services the effect needs.
 */
export const pickCapturedContext = defineRule({
  create: (context) => {
    return {
      CallExpression: (node) => {
        if (!isContextCapture(node)) {
          return;
        }

        const whole = Option.exists(bindingOf(node), (declarator) => {
          return isProvidedWhole(context.sourceCode, declarator);
        });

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
      pickCapturedContext: 'This captures the whole context, which `Effect.provide` then re-provides: the scope of the layer build and every service of the platform. Narrow it: `Effect.map(Effect.context<Services>(), Context.pick(ServiceA, ServiceB))`.',
    },
    type: 'problem',
  },
});
