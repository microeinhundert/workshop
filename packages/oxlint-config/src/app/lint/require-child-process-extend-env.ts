import { Array, Function, Match, Option, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { lacksMakeOption, MAKE, type MakeScope, mayHoldOption, optionsArgument } from '../../shared/lib/effect/child-process-options.ts';
import { pipeCall } from '../../shared/lib/effect/pipe-calls.ts';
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
 * The function that adds environment variables to a command: `ChildProcess.setEnv(command, env)`
 * or, in a pipeline, `command.pipe(ChildProcess.setEnv(env))`.
 */
const SET_ENV = ['ChildProcess.setEnv'];

/**
 * Whether the options are an object literal that gives `env` and neither gives
 * `extendEnv` (`true` or `false`: a stated decision) nor spreads something that may.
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
 * Whether the tag of a template makes a command without
 * `extendEnv`: `make`, or `make({ … })` whose options leave it out.
 */
const isMakeTagWithoutExtendEnv = (scope: MakeScope, tag: ESTree.Node): boolean => {
  if (isReferenceTo(scope.references, tag, MAKE)) {
    return true;
  }

  return tag.type === 'CallExpression' && lacksMakeOption(scope, tag, EXTEND_OPTION);
};

/**
 * Whether a command is written as a `ChildProcess.make` whose options are seen and leave out `extendEnv`: a call, or a
 * template tagged with `make` or `make({ … })`. Any other command (a name, a call of something else) is not seen into.
 */
const isMakeWithoutExtendEnv = (scope: MakeScope, command: ESTree.Node): boolean => {
  return Match.value(unwrapSyntax(command)).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return lacksMakeOption(scope, call, EXTEND_OPTION);
    }),
    Match.discriminator('type')('TaggedTemplateExpression', ({ tag }) => {
      return isMakeTagWithoutExtendEnv(scope, tag);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The calls of `ChildProcess.setEnv` that add `env` to a `ChildProcess.make` without `extendEnv`: the call itself,
 * data-first `setEnv(command, env)`, and the steps of a pipeline that starts from such a command.
 */
const setEnvWithoutExtendEnv = (scope: MakeScope, call: ESTree.CallExpression): readonly ESTree.CallExpression[] => {
  if (isReferenceTo(scope.references, call.callee, SET_ENV)) {
    const callArguments = call.arguments;

    if (Predicate.isTupleOfAtLeast(callArguments, 2) && isMakeWithoutExtendEnv(scope, callArguments[0])) {
      return [call];
    }

    return [];
  }

  return Option.match(pipeCall(scope.references, call), {
    onNone: Function.constant([]),
    onSome: ({ steps, value }) => {
      if (!isMakeWithoutExtendEnv(scope, value)) {
        return [];
      }

      return Array.filter(steps, (step): step is ESTree.CallExpression => {
        return step.type === 'CallExpression' && isReferenceTo(scope.references, step.callee, SET_ENV);
      });
    },
  });
};

/**
 * The calls that give `env` to a `ChildProcess.make` without `extendEnv`:
 * the `make` call itself, and the `setEnv` calls that add to one.
 */
const withoutExtendEnv = (scope: MakeScope, call: ESTree.CallExpression): readonly ESTree.CallExpression[] => {
  if (!isReferenceTo(scope.references, call.callee, MAKE)) {
    return setEnvWithoutExtendEnv(scope, call);
  }

  if (Option.exists(optionsArgument(scope, call), replacesEnvironment)) {
    return [call];
  }

  return [];
};

/**
 * Requires `extendEnv` beside `env` in the options of `ChildProcess.make`, and in the options of the `make` a
 * `ChildProcess.setEnv` adds `env` to (data-first or in a pipeline). Without `extendEnv: true`, `env` replaces the
 * inherited environment, so the child gets no `PATH` and a command found through it fails to start or hangs, with no
 * message that names the cause. Pass `extendEnv: true` to add to the inherited environment, or `extendEnv: false` to
 * state that the replacement is meant. Options the rule cannot see into, a variable or a spread, are accepted, and so
 * is a command that is not written as `make` where `setEnv` is called.
 */
export const requireChildProcessExtendEnv = defineRule({
  create: (context) => {
    const scope: MakeScope = {
      references: packageAndGlobalReferences(context.sourceCode, 'effect', 'effect/process'),
      sourceCode: context.sourceCode,
    };

    return {
      CallExpression: (node) => {
        Array.forEach(withoutExtendEnv(scope, node), (offender) => {
          context.report({
            messageId: 'missingExtendEnv',
            node: offender,
          });
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require extendEnv beside env on ChildProcess.make, and on the make a ChildProcess.setEnv adds env to, so the child keeps the inherited environment (PATH) unless it is meant to lose it.',
    },
    messages: {
      missingExtendEnv: 'Without `extendEnv: true`, `env` replaces the inherited environment, so the child has no `PATH` and may hang or fail to start. Pass `extendEnv: true` (or `extendEnv: false` where the replacement is meant).',
    },
    type: 'problem',
  },
});
