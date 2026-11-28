import { Array, Function, Option, pipe, Predicate, String } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { EFFECT_UI } from '../shared/effect-ui-components.ts';
import { importedPath, packageImports, type PackageImports } from '../shared/module-imports.ts';

/**
 * The constructors below the package whose first argument names the definition a binding holds.
 */
const NAMED_CONSTRUCTORS: readonly string[] = ['Command.make', 'Mount.make', 'Mount.makeStream'];

/**
 * The constructor of a Command class below the package: `class SaveNote extends Command.Service<SaveNote>()(…)`.
 */
const COMMAND_SERVICE: readonly string[] = ['Command.Service'];

/**
 * The node as a call, when it is one.
 */
const callOf = (node: ESTree.Node | null | undefined): Option.Option<ESTree.CallExpression> => {
  return Option.filter(Option.fromNullishOr(node), (candidate): candidate is ESTree.CallExpression => {
    return candidate.type === 'CallExpression';
  });
};

/**
 * Whether a callee reads one of the constructors of the package, under any local name of its import.
 */
const readsConstructor = (imports: PackageImports, constructors: readonly string[], callee: ESTree.Node): boolean => {
  return Option.exists(importedPath(imports, callee), (path) => {
    return Array.contains(constructors, path);
  });
};

/**
 * The string literal a call passes first.
 */
const firstLiteral = (call: ESTree.CallExpression): Option.Option<ESTree.StringLiteral> => {
  return Option.filter(Array.head(call.arguments), (argument): argument is ESTree.StringLiteral => {
    return argument.type === 'Literal' && Predicate.isString(argument.value);
  });
};

/**
 * The name literal of a `Command.make`, `Mount.make` or `Mount.makeStream` call.
 */
const constructorLiteral = (imports: PackageImports, init: ESTree.Node | null | undefined): Option.Option<ESTree.StringLiteral> => {
  const constructed = Option.filter(callOf(init), (call) => {
    return readsConstructor(imports, NAMED_CONSTRUCTORS, call.callee);
  });

  return Option.flatMap(constructed, firstLiteral);
};

/**
 * The name literal of a Command class: the first argument of the call `Command.Service<Self>()` returns.
 */
const serviceLiteral = (imports: PackageImports, superClass: ESTree.Node | null | undefined): Option.Option<ESTree.StringLiteral> => {
  const extended = Option.filter(callOf(superClass), (call) => {
    return Option.exists(callOf(call.callee), (service) => {
      return readsConstructor(imports, COMMAND_SERVICE, service.callee);
    });
  });

  return Option.flatMap(extended, firstLiteral);
};

/**
 * The last slash-separated segment of a definition's name: `SaveNote` of `notes/SaveNote`.
 */
const lastSegment = (name: string): string => {
  return pipe(
    name,
    String.split('/'),
    Array.last,
    Option.getOrElse(() => {
      return name;
    }),
  );
};

/**
 * Reports a definition whose name literal's last segment differs from the name it is bound to.
 */
const check = (context: Context, binding: ESTree.Node | null | undefined, literal: Option.Option<ESTree.StringLiteral>): void => {
  Option.match(literal, {
    onNone: Function.constVoid,
    onSome: (name) => {
      if (binding?.type !== 'Identifier' || lastSegment(name.value) === binding.name) {
        return;
      }

      context.report({
        data: {
          binding: binding.name,
          name: name.value,
        },
        messageId: 'definitionName',
        node: name,
      });
    },
  });
};

/**
 * Requires the name of an Effect UI Command or mount to end in the name it is bound to, as
 * `const DrawChart = Mount.make('DrawChart', …)` and `class SaveNote extends Command.Service<SaveNote>()('notes/SaveNote', …)`
 * do, so a log entry and the code name the same definition.
 */
export const uiDefinitionName = defineRule({
  create: (context) => {
    const imports = packageImports(context.sourceCode.ast, EFFECT_UI);

    return {
      ClassDeclaration: (node) => {
        check(context, node.id, serviceLiteral(imports, node.superClass));
      },
      VariableDeclarator: (node) => {
        check(context, node.id, constructorLiteral(imports, node.init));
      },
    };
  },
  meta: {
    docs: {
      description: 'Require the name of an Effect UI Command or mount to end in the name it is bound to.',
    },
    messages: {
      definitionName: '`{{name}}` names a definition bound to `{{binding}}`. End the name in `{{binding}}`.',
    },
    type: 'suggestion',
  },
});
