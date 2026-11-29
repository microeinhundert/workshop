import { Array, Function, Match, Option, pipe, Predicate } from 'effect';
import type { ESTree, SourceCode, Variable } from 'vite-plus/lint/plugins';

import type { IdentifierNode } from './node-types.ts';
import { isCall } from './pipelines.ts';
import { isReferenceTo, type References } from './references.ts';
import { resolveVariable } from './scope.ts';
import { staticKeyName, staticString } from './static-name.ts';
import { unwrapSyntax } from './typed-wrappers.ts';
import { constInitializer } from './variable-bindings.ts';

/**
 * The constructor of a command, called as a function or written as a template tag.
 */
export const MAKE = ['ChildProcess.make'];

/**
 * The function that pipes one command into another: `ChildProcess.pipeTo(destination, options?)`.
 */
const PIPE_TO = ['ChildProcess.pipeTo'];

/**
 * The names a type uses for an array: `Array<T>` and `ReadonlyArray<T>`.
 */
const ARRAY_TYPE_NAMES = ['Array', 'ReadonlyArray'];

/**
 * What a rule needs to read a `ChildProcess.make` call: how the file's references resolve, and the source to resolve
 * the bindings of the names it is given.
 */
export interface MakeScope {
  readonly references: References;
  readonly sourceCode: SourceCode;
}

/**
 * Whether a type is an array: `T[]`, `readonly T[]`, `Array<T>` or `ReadonlyArray<T>`.
 */
const isArrayType = (type: ESTree.Node): boolean => {
  return Match.value(type).pipe(
    Match.discriminator('type')('TSArrayType', Function.constTrue),
    Match.discriminator('type')('TSTypeOperator', ({ typeAnnotation }) => {
      return isArrayType(typeAnnotation);
    }),
    Match.discriminator('type')('TSTypeReference', ({ typeName }) => {
      return typeName.type === 'Identifier' && Array.contains(ARRAY_TYPE_NAMES, typeName.name);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a binding is declared with an array type: a parameter or a variable with `: string[]`.
 */
const hasArrayType = (variable: Variable): boolean => {
  return Array.some(variable.defs, ({ name }) => {
    return Option.exists(Option.fromNullishOr(name.typeAnnotation), ({ typeAnnotation }) => {
      return isArrayType(typeAnnotation);
    });
  });
};

/**
 * Whether a binding holds an array: a `const` of an array literal (also `as const`) or a binding typed as an array.
 */
const holdsArray = (variable: Variable): boolean => {
  const literal = Option.exists(constInitializer(variable), (initializer) => {
    return unwrapSyntax(initializer).type === 'ArrayExpression';
  });

  return literal || hasArrayType(variable);
};

/**
 * Whether an argument is the arguments of the command, not its options: an array written out, or a name bound to an array.
 * A name the rule cannot resolve to an array (an import, a parameter without a type, a `let`, a call) is not taken for
 * the arguments, so it is taken as options the rule cannot see into.
 */
const isArgumentList = (scope: MakeScope, argument: ESTree.Node): boolean => {
  return Match.value(unwrapSyntax(argument)).pipe(
    Match.discriminator('type')('ArrayExpression', Function.constTrue),
    Match.discriminator('type')('Identifier', (identifier) => {
      return Option.exists(resolveVariable(scope.sourceCode, identifier), holdsArray);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a node is the identifier `undefined`: an option given it is not set, and falls back to its default.
 */
const isUndefinedValue = (node: ESTree.Node): boolean => {
  return node.type === 'Identifier' && node.name === 'undefined';
};

/**
 * Whether an object property sets the option, under a plain or a string key, to something other than `undefined`, or
 * may set it: a spread, whose properties the rule cannot see.
 */
const mayHoldOption = (property: ESTree.ObjectExpression['properties'][number], option: string): boolean => {
  return Match.value(property).pipe(
    Match.discriminator('type')('Property', (keyed) => {
      return Option.contains(staticKeyName(keyed), option) && !isUndefinedValue(keyed.value);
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
 * The arguments of a `make(command, …)` call after the command.
 */
const afterCommand = (call: ESTree.CallExpression): readonly ESTree.CallExpression['arguments'][number][] => {
  return Array.drop(call.arguments, 1);
};

/**
 * The argument of a `ChildProcess.make` call that may hold its options: the only argument of the tag form
 * `` ChildProcess.make(options)`…` ``, else the last one after the command (`make(command, options)`,
 * `make(command, args, options)`), unless it is the only one and is the arguments of the command (`make(command, args)`).
 */
const optionsArgument = (scope: MakeScope, call: ESTree.CallExpression): Option.Option<ESTree.CallExpression['arguments'][number]> => {
  if (isTemplateTag(call)) {
    return Array.head(call.arguments);
  }

  return pipe(
    Array.last(afterCommand(call)),
    Option.filter((last) => {
      return Predicate.isTupleOfAtLeast(afterCommand(call), 2) || !isArgumentList(scope, last);
    }),
  );
};

/**
 * Whether a call of `ChildProcess.make` leaves out the option: its options are seen and do not set it, or there are
 * none. Options the rule cannot see into (a variable it cannot resolve to an array, a spread) are taken as setting it.
 */
export const lacksMakeOption = (scope: MakeScope, call: ESTree.CallExpression, option: string): boolean => {
  return (
    isReferenceTo(scope.references, call.callee, MAKE) &&
    !Option.exists(optionsArgument(scope, call), (options) => {
      return maySetOption(options, option);
    })
  );
};

/**
 * The node a command is written as: the call, or the tagged template when the call is its tag.
 */
const commandNode = (node: ESTree.Node): ESTree.Node => {
  if (node.type === 'CallExpression' && isTemplateTag(node)) {
    return node.parent;
  }

  return node;
};

/**
 * How many `const` aliases a command is followed through.
 */
const ALIAS_LIMIT = 3;

/**
 * Whether a tag makes a command: `ChildProcess.make` or `ChildProcess.make({ … })`.
 */
const isMakeTag = (scope: MakeScope, tag: ESTree.Node): boolean => {
  if (isReferenceTo(scope.references, tag, MAKE)) {
    return true;
  }

  return isCall(tag) && isReferenceTo(scope.references, tag.callee, MAKE);
};

/**
 * The initializer of the `const` a name is bound by.
 */
const aliasedValue = (scope: MakeScope, identifier: IdentifierNode): Option.Option<ESTree.Node> => {
  return Option.flatMap(resolveVariable(scope.sourceCode, identifier), constInitializer);
};

/**
 * Whether an expression is visibly a command: a call of `ChildProcess.make`, a template tagged with it (also with
 * options, `make({ … })`…``), or a name bound by a `const` to one.
 */
export const isCommand = (scope: MakeScope, expression: ESTree.Node, depth = 0): boolean => {
  return Match.value(unwrapSyntax(expression)).pipe(
    Match.discriminator('type')('CallExpression', ({ callee }) => {
      return isReferenceTo(scope.references, callee, MAKE);
    }),
    Match.discriminator('type')('TaggedTemplateExpression', ({ tag }) => {
      return isMakeTag(scope, tag);
    }),
    Match.discriminator('type')('Identifier', (identifier) => {
      if (depth >= ALIAS_LIMIT) {
        return false;
      }

      return Option.exists(aliasedValue(scope, identifier), (initializer) => {
        return isCommand(scope, initializer, depth + 1);
      });
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The value an object of options gives the key `to`, when it gives one.
 */
const toOption = (options: ESTree.ObjectExpression): Option.Option<ESTree.Node> => {
  return Array.findFirst(options.properties, (member) => {
    return Match.value(member).pipe(
      Match.discriminator('type')('Property', (property) => {
        return Option.liftPredicate(property.value, () => {
          return Option.contains(staticKeyName(property), 'to');
        });
      }),
      Match.orElse(Option.none<ESTree.Node>),
    );
  });
};

/**
 * Whether the options of `pipeTo` send the source into the destination's stdin: no `to`, or `to: 'stdin'`. Any other
 * `to` (`'fd3'`) leaves the destination's stdin to its own option. Options the rule cannot see into are taken as
 * sending to stdin.
 */
const sendsToStdin = (options: ESTree.Node): boolean => {
  return Match.value(options).pipe(
    Match.discriminator('type')('ObjectExpression', (written) => {
      return Option.match(toOption(written), {
        onNone: Function.constTrue,
        onSome: (value) => {
          return Option.contains(staticString(value), 'stdin');
        },
      });
    }),
    Match.orElse(Function.constTrue),
  );
};

/**
 * Whether the `command` is the destination of a `ChildProcess.pipeTo` call that sends into its stdin. The runtime reads
 * `pipeTo(source, destination, options?)` when both of the first two arguments are commands, else the data-last
 * `pipeTo(destination, options?)`; so the second argument is the destination's only when it is visibly a command, and
 * otherwise it is the options, also when held in a variable.
 */
const isStdinDestinationIn = (scope: MakeScope, piping: ESTree.CallExpression, command: ESTree.Node): boolean => {
  const dataFirst = Option.exists(Array.get(piping.arguments, 1), (second) => {
    return isCommand(scope, second);
  });

  const destination = Array.get(piping.arguments, dataFirst ? 1 : 0);
  const options = Array.get(piping.arguments, dataFirst ? 2 : 1);

  return (
    Option.contains(destination, command) &&
    Option.match(options, {
      onNone: Function.constTrue,
      onSome: sendsToStdin,
    })
  );
};

/**
 * Whether a command is only the destination of `ChildProcess.pipeTo`, written in place, and piped into its stdin. The
 * spawner replaces the stdin of the destination with the stream of the source, so its own stdin is never used; with
 * `to: 'fd3'` it is not replaced. A command bound to a name and piped later is not seen.
 */
export const isPipeDestination = (scope: MakeScope, node: ESTree.Node): boolean => {
  const command = commandNode(node);

  return pipe(
    Option.fromNullishOr(command.parent),
    Option.filter(isCall),
    Option.filter((piping) => {
      return isReferenceTo(scope.references, piping.callee, PIPE_TO);
    }),
    Option.exists((piping) => {
      return isStdinDestinationIn(scope, piping, command);
    }),
  );
};
