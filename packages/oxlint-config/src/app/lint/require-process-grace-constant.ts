import { Array, Function, Match, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { MAKE, optionsArgument } from '../../shared/lib/effect/child-process-options.ts';
import { isReferenceTo, packageAndGlobalReferences, packageReferences, type References } from '../../shared/lib/references.ts';
import { staticKeyName } from '../../shared/lib/static-name.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * Option of `ChildProcess.make` that bounds how long stopping the process may take.
 */
const FORCE_KILL_OPTION = 'forceKillAfter';

/**
 * The package the grace constants come from.
 */
const EFFECT_KIT = '@microeinhundert/effect-kit';

/**
 * The grace constants of `@microeinhundert/effect-kit`: the default, and the longer one for a command that writes.
 */
const GRACE_CONSTANTS = ['PROCESS_GRACE', 'WRITE_GRACE'];

/**
 * Whether a value is one of the grace constants imported from effect-kit (under any local name,
 * or as a member of a namespace import), a fallback to one (`limits.grace ?? PROCESS_GRACE`),
 * which is how a caller's own choice still ends in a constant, or a choice between them
 * (`writes ? WRITE_GRACE : PROCESS_GRACE`), for a command that writes in one mode only.
 */
const isGraceConstant = (references: References, value: ESTree.Node): boolean => {
  return Match.value(unwrapSyntax(value)).pipe(
    Match.discriminator('type')('LogicalExpression', ({ operator, right }) => {
      return operator === '??' && isGraceConstant(references, right);
    }),
    Match.discriminator('type')('ConditionalExpression', ({ alternate, consequent }) => {
      return isGraceConstant(references, consequent) && isGraceConstant(references, alternate);
    }),
    Match.orElse((node) => {
      return isReferenceTo(references, node, GRACE_CONSTANTS);
    }),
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
const unlistedGraces = (references: References, options: ESTree.Node): readonly ESTree.Node[] => {
  return Match.value(unwrapSyntax(options)).pipe(
    Match.discriminator('type')('ObjectExpression', ({ properties }) => {
      return Array.filter(Array.filter(properties, isForceKill), (property) => {
        return !isGraceConstant(references, property.value);
      });
    }),
    Match.orElse(Function.constant([])),
  );
};

/**
 * Requires the `forceKillAfter` of every `ChildProcess.make` call and template to be `PROCESS_GRACE` or `WRITE_GRACE`
 * of `@microeinhundert/effect-kit` (or a fallback to one, `limits.grace ?? PROCESS_GRACE`, or a choice between the two,
 * `writes ? WRITE_GRACE : PROCESS_GRACE`), so the time a stopped process gets is defined once and a longer grace is a
 * named class, not a number that differs per module. Options the rule cannot see into, a variable or a spread, are
 * accepted, as `house/require-child-process-force-kill` accepts them; a call without the option is that rule's report.
 * The preset enables the rule for `src/**`, `tests/**`, `tooling/**` and `scripts/**`; `@microeinhundert/oxlint-config`
 * cannot import effect-kit, which it lints, and turns it off for its own scripts and tests.
 */
export const requireProcessGraceConstant = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect', 'effect/process');

    const effectKit = packageReferences(context.sourceCode, EFFECT_KIT);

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
            Array.forEach(unlistedGraces(effectKit, options), (property) => {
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
      unlistedGrace:
        'Give `forceKillAfter` effect-kit’s `PROCESS_GRACE` (the default) or `WRITE_GRACE` (a command whose stop must not cut off a write), not a duration of this module; a command that writes in one mode only chooses between them in place (`writes ? WRITE_GRACE : PROCESS_GRACE`). Import them from `@microeinhundert/effect-kit`. A relative import of the constant is not recognised, and a package that cannot import effect-kit turns this rule off for the file in its configuration, with the reason.',
    },
    type: 'problem',
  },
});
