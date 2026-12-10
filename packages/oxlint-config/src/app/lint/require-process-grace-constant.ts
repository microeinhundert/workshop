import { Array, Function, Match, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { MAKE, optionsArgument } from '../../shared/lib/child-process-options.ts';
import { isReferenceTo, packageAndGlobalReferences } from '../../shared/lib/references.ts';
import { staticKeyName } from '../../shared/lib/static-name.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * Option of `ChildProcess.make` that bounds how long stopping the process may take.
 */
const FORCE_KILL_OPTION = 'forceKillAfter';

/**
 * The grace constants of `@microeinhundert/effect-kit`: the default, and the longer one for a command that writes.
 */
const GRACE_CONSTANTS = ['PROCESS_GRACE', 'WRITE_GRACE'];

/**
 * Whether a value is one of the grace constants, or a fallback to one (`limits.grace ?? PROCESS_GRACE`), which is how a
 * caller's own choice still ends in a constant.
 */
const isGraceConstant = (value: ESTree.Node): boolean => {
  return Match.value(unwrapSyntax(value)).pipe(
    Match.discriminator('type')('Identifier', ({ name }) => {
      return Array.contains(GRACE_CONSTANTS, name);
    }),
    Match.discriminator('type')('LogicalExpression', ({ operator, right }) => {
      return operator === '??' && isGraceConstant(right);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a member of an object of options is the `forceKillAfter` property.
 */
const isForceKill = (member: ESTree.ObjectExpression['properties'][number]): member is ESTree.ObjectProperty => {
  return member.type === 'Property' && Option.contains(staticKeyName(member), FORCE_KILL_OPTION);
};

/**
 * The `forceKillAfter` properties of an object of options that give a value other than a grace constant.
 */
const unlistedGraces = (options: ESTree.Node): readonly ESTree.Node[] => {
  return Match.value(unwrapSyntax(options)).pipe(
    Match.discriminator('type')('ObjectExpression', ({ properties }) => {
      return Array.filter(Array.filter(properties, isForceKill), (property) => {
        return !isGraceConstant(property.value);
      });
    }),
    Match.orElse(Function.constant([])),
  );
};

/**
 * Requires the `forceKillAfter` of every `ChildProcess.make` call and template to be `PROCESS_GRACE` or `WRITE_GRACE`
 * of `@microeinhundert/effect-kit` (or a fallback to one, `limits.grace ?? PROCESS_GRACE`), so the time a stopped
 * process gets is defined once and a longer grace is a named class, not a number that differs per module. Options the
 * rule cannot see into, a variable or a spread, are accepted, as `house/require-child-process-force-kill` accepts them;
 * a call without the option is that rule's report. The preset enables the rule for `src/**`: a test or a tool of the
 * repository's own tooling may pick its own grace, and `@microeinhundert/oxlint-config` cannot import effect-kit, which
 * it lints.
 */
export const requireProcessGraceConstant = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect', 'effect/process');

    const scope = {
      references,
      sourceCode: context.sourceCode,
    };

    return {
      CallExpression: (node) => {
        if (!isReferenceTo(references, node.callee, MAKE)) {
          return;
        }

        Option.match(optionsArgument(scope, node), {
          onNone: Function.constVoid,
          onSome: (options) => {
            Array.forEach(unlistedGraces(options), (property) => {
              context.report({
                messageId: 'unlistedGrace',
                node: property,
              });
            });
          },
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require forceKillAfter to be effect-kit’s PROCESS_GRACE or WRITE_GRACE, so the grace of a stopped process is defined once.',
    },
    messages: {
      unlistedGrace: 'Give `forceKillAfter` effect-kit’s `PROCESS_GRACE` (the default) or `WRITE_GRACE` (a command whose stop must not cut off a write), not a duration of this module.',
    },
    type: 'problem',
  },
});
