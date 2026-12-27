import { Array } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { componentConstructions } from '../../shared/lib/effect-ui/component-constructions.ts';

/**
 * Keeps each Effect UI component in a module of its own, named for it, with its test at the mirrored path: a module
 * that builds a second `Html.component(…)` anywhere (a binding, `export default`, an object property or a factory's
 * return value) is reported at every component after the first.
 */
export const oneComponentPerFile = defineRule({
  create: (context) => {
    return {
      Program: () => {
        Array.forEach(Array.drop(componentConstructions(context.sourceCode), 1), (definition) => {
          context.report({
            messageId: 'secondComponent',
            node: definition,
          });
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require one Effect UI component per module.',
    },
    messages: {
      secondComponent: 'This module already defines a component; move this one to a module of its own, named for it.',
    },
    type: 'suggestion',
  },
});
