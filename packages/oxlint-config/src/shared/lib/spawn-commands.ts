import { Array, Equal, HashSet, Match, Option, pipe } from 'effect';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { isReferenceTo, packageAndGlobalReferences } from './references.ts';
import { resolveVariable } from './scope.ts';
import { staticKeyName, staticString } from './static-name.ts';
import { unwrapSyntax } from './typed-wrappers.ts';
import { constInitializer } from './variable-bindings.ts';

/**
 * The values of a stream option that leave nothing in a pipe to drain.
 */
const UNPIPED = HashSet.make('ignore', 'inherit');

/**
 * How many `const` aliases a command is followed through.
 */
const ALIAS_LIMIT = 3;

/**
 * The constructor of a command, called as a function or written as the tag of a template.
 */
const MAKE = ['ChildProcess.make'];

/**
 * The value of an object member that is the property `name`.
 */
const namedValue = (member: ESTree.ObjectExpression['properties'][number], name: string): Option.Option<ESTree.Node> => {
  return Match.value(member).pipe(
    Match.discriminator('type')('Property', (property) => {
      return pipe(
        staticKeyName(property),
        Option.filter(Equal.equals(name)),
        Option.map(() => {
          return property.value;
        }),
      );
    }),
    Match.orElse(Option.none<ESTree.Node>),
  );
};

/**
 * The value an object of options gives the key `name`, when it gives one.
 */
const optionValue = (options: ESTree.Node, name: string): Option.Option<ESTree.Node> => {
  return Match.value(options).pipe(
    Match.discriminator('type')('ObjectExpression', ({ properties }) => {
      return Array.findFirst(properties, (member) => {
        return namedValue(member, name);
      });
    }),
    Match.orElse(Option.none<ESTree.Node>),
  );
};

/**
 * Whether a stream option leaves no pipe: `'ignore'`, `'inherit'`, or the object form `{ stream: 'ignore' }`.
 */
const isUnpiped = (value: ESTree.Node): boolean => {
  const text = Option.orElse(staticString(value), () => {
    return Option.flatMap(optionValue(value, 'stream'), staticString);
  });

  return Option.exists(text, (stream) => {
    return HashSet.has(UNPIPED, stream);
  });
};

/**
 * The arguments of the `ChildProcess.make` call a command is written as, in place or through `const` aliases: the call
 * itself, the call that tags a template (`` ChildProcess.make({ … })`cmd` ``) or a name bound to either. None for a
 * command the syntax tree does not show, a parameter or a call of anything else.
 */
const makeArguments = (sourceCode: SourceCode, command: ESTree.Node, depth: number): Option.Option<readonly ESTree.Argument[]> => {
  const references = packageAndGlobalReferences(sourceCode, 'effect', 'effect/process');

  return Match.value(unwrapSyntax(command)).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return Option.liftPredicate(call.arguments, () => {
        return isReferenceTo(references, call.callee, MAKE);
      });
    }),
    Match.discriminator('type')('TaggedTemplateExpression', ({ tag }) => {
      return makeArguments(sourceCode, tag, depth);
    }),
    Match.discriminator('type')('Identifier', (identifier) => {
      return pipe(
        Option.liftPredicate(identifier, () => {
          return depth < ALIAS_LIMIT;
        }),
        Option.flatMap((name) => {
          return resolveVariable(sourceCode, name);
        }),
        Option.flatMap(constInitializer),
        Option.flatMap((initializer) => {
          return makeArguments(sourceCode, initializer, depth + 1);
        }),
      );
    }),
    Match.orElse(Option.none<readonly ESTree.Argument[]>),
  );
};

/**
 * The output streams of a command that are piped, and so have to be read: `stdout` and `stderr` unless an option of the
 * command (`stderr: 'ignore'`, `stdout: { stream: 'inherit' }`) leaves them out. None for a command the syntax tree
 * does not show.
 */
export const pipedStreams = (sourceCode: SourceCode, command: ESTree.Node): Option.Option<readonly string[]> => {
  return Option.map(makeArguments(sourceCode, command, 0), (args) => {
    return Array.filter(['stderr', 'stdout'], (stream) => {
      return !Array.some(args, (argument) => {
        return Option.exists(optionValue(argument, stream), isUnpiped);
      });
    });
  });
};
