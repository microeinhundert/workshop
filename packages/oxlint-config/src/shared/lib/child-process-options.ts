import { Array, Function, Match, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isReferenceTo, type References } from './references.ts';
import { staticKeyName } from './static-name.ts';

/**
 * The constructor of a command, called as a function or written as a template tag.
 */
export const MAKE = ['ChildProcess.make'];

/**
 * Whether an object property sets the option, under a plain or a string key, or may set it: a spread, whose properties
 * the rule cannot see.
 */
const mayHoldOption = (property: ESTree.ObjectExpression['properties'][number], option: string): boolean => {
  return Match.value(property).pipe(
    Match.discriminator('type')('Property', (keyed) => {
      return Option.contains(staticKeyName(keyed), option);
    }),
    Match.orElse(Function.constTrue),
  );
};

/**
 * Whether the options of a call set the option or may set it: an object literal with the option or a spread, or any
 * value the rule cannot see into, as a variable. A string, an array or a template is not options.
 */
const maySetOption = (options: ESTree.CallExpression['arguments'][number], option: string): boolean => {
  return Match.value(options).pipe(
    Match.discriminator('type')('ObjectExpression', ({ properties }) => {
      return Array.some(properties, (property) => {
        return mayHoldOption(property, option);
      });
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
 * Whether a call of `ChildProcess.make` leaves out the option: its options are seen and do not set it, or there are none.
 */
export const lacksMakeOption = (references: References, call: ESTree.CallExpression, option: string): boolean => {
  return (
    isReferenceTo(references, call.callee, MAKE) &&
    !Option.exists(optionsArgument(call), (options) => {
      return maySetOption(options, option);
    })
  );
};
