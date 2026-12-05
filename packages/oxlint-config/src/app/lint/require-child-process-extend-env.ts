import { Array, Function, Match, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { MAKE, type MakeScope, mayHoldOption, optionsArgument } from '../../shared/lib/child-process-options.ts';
import { isReferenceTo, packageAndGlobalReferences } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * Option of `ChildProcess.make` that replaces the child's environment.
 */
const ENV_OPTION = 'env';

/**
 * Option that merges `env` into the inherited environment instead of replacing it.
 */
const EXTEND_OPTION = 'extendEnv';

/**
 * Whether the options are an object literal that gives `env` and neither gives `extendEnv` (`true` or `false`: a stated
 * decision) nor spreads something that may.
 */
const replacesEnvironment = (options: ESTree.Node): boolean => {
  return Match.value(unwrapSyntax(options)).pipe(
    Match.discriminator('type')('ObjectExpression', ({ properties }) => {
      const setsEnv = Array.some(properties, (property) => {
        return property.type === 'Property' && mayHoldOption(property, ENV_OPTION);
      });

      return (
        setsEnv &&
        !Array.some(properties, (property) => {
          return mayHoldOption(property, EXTEND_OPTION);
        })
      );
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Requires `extendEnv` beside `env` in the options of `ChildProcess.make`. Without `extendEnv: true`, `env` replaces the
 * inherited environment, so the child gets no `PATH` and a command found through it fails to start or hangs, with no
 * message that names the cause. Pass `extendEnv: true` to add to the inherited environment, or `extendEnv: false` to
 * state that the replacement is meant. Options the rule cannot see into, a variable or a spread, are accepted.
 */
export const requireChildProcessExtendEnv = defineRule({
  create: (context) => {
    const scope: MakeScope = {
      references: packageAndGlobalReferences(context.sourceCode, 'effect', 'effect/process'),
      sourceCode: context.sourceCode,
    };

    return {
      CallExpression: (node) => {
        if (!isReferenceTo(scope.references, node.callee, MAKE)) {
          return;
        }

        if (!Option.exists(optionsArgument(scope, node), replacesEnvironment)) {
          return;
        }

        context.report({
          messageId: 'missingExtendEnv',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require extendEnv beside env on ChildProcess.make, so the child keeps the inherited environment (PATH) unless it is meant to lose it.',
    },
    messages: {
      missingExtendEnv: 'Without `extendEnv: true`, `env` replaces the inherited environment, so the child has no `PATH` and may hang or fail to start. Pass `extendEnv: true` (or `extendEnv: false` where the replacement is meant).',
    },
    type: 'problem',
  },
});
