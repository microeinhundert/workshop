import { Array, Function, Match, Option, pipe, Predicate } from 'effect';
import type { ESTree, SourceCode, Variable } from 'vite-plus/lint/plugins';

import { isCall } from './pipelines.ts';
import { isReferenceTo, type References } from './references.ts';
import { resolveVariable } from './scope.ts';
import { staticKeyName } from './static-name.ts';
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
 * Whether an argument is an object literal, the options of `pipeTo` after its destination.
 */
const isOptionsObject = (argument: ESTree.Node): boolean => {
  return argument.type === 'ObjectExpression';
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
 * Whether the `command` is the destination among the arguments of a `ChildProcess.pipeTo` call: the first of the
 * data-last `pipeTo(destination, options?)`, the second of `pipeTo(source, destination, options?)`.
 */
const isDestinationIn = (piping: ESTree.CallExpression, command: ESTree.Node): boolean => {
  return Option.exists(
    Array.findFirstIndex(piping.arguments, (argument) => {
      return argument === command;
    }),
    (index) => {
      if (index > 0) {
        return true;
      }

      return Option.match(Array.get(piping.arguments, 1), {
        onNone: Function.constTrue,
        onSome: isOptionsObject,
      });
    },
  );
};

/**
 * Whether a command is only the destination of `ChildProcess.pipeTo`, written in place. The spawner replaces the stdin
 * of the destination with the stream of the source, so its own stdin is never used. A command bound to a name and piped
 * later is not seen.
 */
export const isPipeDestination = (references: References, node: ESTree.Node): boolean => {
  const command = commandNode(node);

  return pipe(
    Option.fromNullishOr(command.parent),
    Option.filter(isCall),
    Option.filter((piping) => {
      return isReferenceTo(references, piping.callee, PIPE_TO);
    }),
    Option.exists((piping) => {
      return isDestinationIn(piping, command);
    }),
  );
};
