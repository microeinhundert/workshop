import { Array } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { componentConstructions } from '../../shared/lib/effect-ui/component-constructions.ts';
import { isReferenceStartingWith, packageReferences } from '../../shared/lib/references.ts';

/**
 * The package whose `Effect.run*` functions run an effect.
 */
const EFFECT = 'effect';

/**
 * The prefix of every function of `Effect` that runs an effect, with or without the caller's services.
 */
const RUN_PREFIX = 'Effect.run';

/**
 * Bans running an effect in a module that defines an Effect UI component, `Effect.runPromiseWith` and the other
 * `*With` variants included: a component's effects run in its Commands, mounts and Subscriptions, on the runtime that
 * renders it, which interrupts them when the component unmounts.
 */
export const noEffectRunInComponents = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, EFFECT);
    const isComponentModule = Array.isReadonlyArrayNonEmpty(componentConstructions(context.sourceCode));

    return {
      ImportSpecifier: (node) => {
        if (!isComponentModule || !isReferenceStartingWith(references, node.local, RUN_PREFIX)) {
          return;
        }

        context.report({
          messageId: 'runInComponent',
          node,
        });
      },
      MemberExpression: (node) => {
        if (!isComponentModule || !isReferenceStartingWith(references, node, RUN_PREFIX)) {
          return;
        }

        context.report({
          messageId: 'runInComponent',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow Effect.run* in a module that defines an Effect UI component.',
    },
    messages: {
      runInComponent: 'A component runs no effect itself. Run it in a Command, a mount or a Subscription, on the runtime that renders the component.',
    },
    type: 'problem',
  },
});
