import { Array, Function, Match, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { staticKeyName } from '../../shared/lib/static-name.ts';

/**
 * Option of `ChildProcess.make` that bounds how long stopping the process may take.
 */
const FORCE_KILL_OPTION = 'forceKillAfter';

/**
 * The constructor of a command, called as a function or written as a template tag.
 */
const MAKE = ['ChildProcess.make'];

/**
 * Whether an object property sets `forceKillAfter`, under a plain or a string key, or may set it: a spread, whose
 * properties the rule cannot see.
 */
const mayHoldForceKill = (property: ESTree.ObjectExpression['properties'][number]): boolean => {
  return Match.value(property).pipe(
    Match.discriminator('type')('Property', (keyed) => {
      return Option.contains(staticKeyName(keyed), FORCE_KILL_OPTION);
    }),
    Match.orElse(Function.constTrue),
  );
};

/**
 * Whether the options of a call set `forceKillAfter` or may set it: an object literal with the option or a spread,
 * or any value the rule cannot see into, as a variable. A string, an array or a template is not options.
 */
const mayForceKill = (options: ESTree.CallExpression['arguments'][number]): boolean => {
  return Match.value(options).pipe(
    Match.discriminator('type')('ObjectExpression', ({ properties }) => {
      return Array.some(properties, mayHoldForceKill);
    }),
    Match.discriminator('type')('ArrayExpression', 'Literal', 'TemplateLiteral', Function.constFalse),
    Match.orElse(Function.constTrue),
  );
};

/**
 * Whether a call makes the tag of a tagged template, `ChildProcess.make(options)`.
 */
const isTemplateTag = (call: ESTree.CallExpression): boolean => {
  const { parent } = call;

  return parent.type === 'TaggedTemplateExpression' && parent.tag === call;
};

/**
 * The argument of a `ChildProcess.make` call that may hold its options: the only argument of the tag form
 * `` ChildProcess.make(options)`…` ``, else the last one after the command (`make(command, options)`,
 * `make(command, args, options)`).
 */
const optionsArgument = (call: ESTree.CallExpression): Option.Option<ESTree.CallExpression['arguments'][number]> => {
  return Match.value(isTemplateTag(call)).pipe(
    Match.when(true, () => {
      return Array.head(call.arguments);
    }),
    Match.orElse(() => {
      return Array.last(Array.drop(call.arguments, 1));
    }),
  );
};

/**
 * Whether a call of `ChildProcess.make` leaves out `forceKillAfter`.
 */
const lacksForceKill = (references: References, call: ESTree.CallExpression): boolean => {
  return isReferenceTo(references, call.callee, MAKE) && !Option.exists(optionsArgument(call), mayForceKill);
};

/**
 * Requires `forceKillAfter` on every `ChildProcess.make` call and template (`` ChildProcess.make`…` ``). Without it,
 * closing the scope of a process that ignores `SIGTERM` waits for it with no time limit, so an interrupted or timed-out
 * run never ends. Options the rule cannot see into, a variable or a spread, are accepted: a spread is not followed to its source, because the rule sees only the syntax tree, so `{ ...command.options }` passes and the options it copies have to come from a command that this rule checked.
 */
export const requireChildProcessForceKill = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect', 'effect/process');

    return {
      CallExpression: (node) => {
        if (!lacksForceKill(references, node)) {
          return;
        }

        context.report({
          messageId: 'missingForceKill',
          node,
        });
      },
      TaggedTemplateExpression: (node) => {
        if (!isReferenceTo(references, node.tag, MAKE)) {
          return;
        }

        context.report({
          messageId: 'missingForceKill',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require forceKillAfter on ChildProcess.make, so stopping a process has a time limit.',
    },
    messages: {
      missingForceKill: 'Without `forceKillAfter`, stopping this process waits for it to exit with no time limit. Pass `{ forceKillAfter: Duration… }` in its options.',
    },
    type: 'problem',
  },
});
