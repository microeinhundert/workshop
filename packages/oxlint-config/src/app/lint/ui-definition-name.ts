import { Array, Function, Option, pipe, Predicate, String } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { EFFECT_UI } from '../../shared/lib/effect-ui/component-constructions.ts';
import { pipeCall } from '../../shared/lib/effect/pipe-calls.ts';
import { isReferenceTo, packageReferences, type References } from '../../shared/lib/references.ts';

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
 * The string literal a call passes first.
 */
const firstLiteral = (call: ESTree.CallExpression): Option.Option<ESTree.StringLiteral> => {
  return Option.filter(Array.head(call.arguments), (argument): argument is ESTree.StringLiteral => {
    return argument.type === 'Literal' && Predicate.isString(argument.value);
  });
};

/**
 * The call a value starts from: the value piped first through every `pipe` around it, `Mount.make(…)` of
 * `Mount.make(…).pipe(f)` and of `pipe(Mount.make(…), f)`.
 */
const pipedFrom = (effect: References, call: ESTree.CallExpression): ESTree.CallExpression => {
  return Option.match(
    Option.flatMap(pipeCall(effect, call), ({ value }) => {
      return callOf(value);
    }),
    {
      onNone: Function.constant(call),
      onSome: (value) => {
        return pipedFrom(effect, value);
      },
    },
  );
};

/**
 * The name literal of a `Command.make`, `Mount.make` or `Mount.makeStream` call, piped or not.
 */
const constructorLiteral = (references: References, effect: References, init: ESTree.Node | null | undefined): Option.Option<ESTree.StringLiteral> => {
  const piped = Option.map(callOf(init), (call) => {
    return pipedFrom(effect, call);
  });

  const constructed = Option.filter(piped, (call) => {
    return isReferenceTo(references, call.callee, NAMED_CONSTRUCTORS);
  });

  return Option.flatMap(constructed, firstLiteral);
};

/**
 * The name literal of a Command class: the first argument of the call `Command.Service<Self>()` returns.
 */
const serviceLiteral = (references: References, superClass: ESTree.Node | null | undefined): Option.Option<ESTree.StringLiteral> => {
  const extended = Option.filter(callOf(superClass), (call) => {
    return Option.exists(callOf(call.callee), (service) => {
      return isReferenceTo(references, service.callee, COMMAND_SERVICE);
    });
  });

  return Option.flatMap(extended, firstLiteral);
};

/**
 * The last slash-separated segment of a definition's name: `SaveNote` of `notes/SaveNote`.
 */
const lastSegment = (name: string): string => {
  return pipe(name, String.split('/'), Array.lastNonEmpty);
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
 * The name literal a variable's initializer gives its definition: the constructor call, piped or not, or the Command
 * class expression it holds.
 */
const initializerLiteral = (references: References, effect: References, init: ESTree.Node | null | undefined): Option.Option<ESTree.StringLiteral> => {
  const classExpression = Option.filter(Option.fromNullishOr(init), (candidate): candidate is ESTree.Class => {
    return candidate.type === 'ClassExpression';
  });

  return Option.match(classExpression, {
    onNone: () => {
      return constructorLiteral(references, effect, init);
    },
    onSome: ({ superClass }) => {
      return serviceLiteral(references, superClass);
    },
  });
};

/**
 * Requires the name of an Effect UI Command or mount to end in the name it is bound to, as
 * `const DrawChart = Mount.make('DrawChart', …)` and
 * `class SaveNote extends Command.Service<SaveNote>()('notes/SaveNote', …)` do, so a log entry and the code name the
 * same definition. A definition piped on (`Mount.make(…).pipe(f)`) and a class expression bound to a variable are named
 * by that variable.
 */
export const uiDefinitionName = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, EFFECT_UI);
    const effect = packageReferences(context.sourceCode, 'effect');

    return {
      ClassDeclaration: (node) => {
        check(context, node.id, serviceLiteral(references, node.superClass));
      },
      VariableDeclarator: (node) => {
        check(context, node.id, initializerLiteral(references, effect, node.init));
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
