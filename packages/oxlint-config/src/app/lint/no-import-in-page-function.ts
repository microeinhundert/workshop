import { Array, Effect, Function, HashSet, Match, Option, pipe, Schema, String } from 'effect';
import { type Context, defineRule, type ESTree, type Reference, type Variable } from 'vite-plus/lint/plugins';

import { memberName } from '../../shared/lib/member-name.ts';
import { ancestorsBelowProgram } from '../../shared/lib/node-ancestors.ts';
import { isRuntimeFunction } from '../../shared/lib/node-types.ts';
import { ruleOptions } from '../../shared/lib/rule-options.ts';
import { resolveVariable } from '../../shared/lib/scope.ts';

/**
 * The Playwright methods that send a function to the page as its source text.
 */
const PAGE_METHODS = HashSet.make('$$eval', '$eval', 'addInitScript', 'evaluate', 'evaluateHandle', 'waitForFunction');

/**
 * A function that runs in the page.
 */
type PageFunction = ESTree.ArrowFunctionExpression | ESTree.Function;

/**
 * The function a variable is declared as: a function declaration, or a `const` initialized with a function expression.
 * A parameter is a runtime value, though its definition's node is the function it belongs to, which is not the function
 * the argument stands for.
 */
const boundFunction = ({ defs }: Variable): Option.Option<PageFunction> => {
  const definition = Option.filter(Array.head(defs), ({ type }) => {
    return type !== 'Parameter';
  });

  return Option.flatMap(definition, ({ node }) => {
    return Match.value(node).pipe(
      Match.discriminator('type')('VariableDeclarator', ({ init }) => {
        return Option.filter(Option.fromNullishOr(init), isRuntimeFunction);
      }),
      Match.orElse((declaration) => {
        return Option.liftPredicate(declaration, isRuntimeFunction);
      }),
    );
  });
};

/**
 * The function an argument of a page call stands for: written inline, or an identifier bound in the file to a function
 * declaration, or to a function expression by a `const`.
 */
const functionOf = (context: Context, argument: ESTree.Argument): Option.Option<PageFunction> => {
  return Match.value(argument).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return Option.flatMap(resolveVariable(context.sourceCode, identifier), boundFunction);
    }),
    Match.orElse((expression) => {
      return Option.liftPredicate(expression, isRuntimeFunction);
    }),
  );
};

/**
 * Whether a variable has a declaration in the file.
 */
const isDeclared = ({ defs }: Variable): boolean => {
  return Array.isReadonlyArrayNonEmpty(defs);
};

/**
 * Whether an identifier is the value a TypeScript expression wrapper (`as`, `!`, `satisfies`, `<T>x`, `f<T>`) keeps
 * at runtime, not part of its type.
 */
const isWrappedValue = (identifier: ESTree.Node): boolean => {
  return Match.value(identifier.parent).pipe(
    Match.discriminator('type')('TSAsExpression', 'TSInstantiationExpression', 'TSNonNullExpression', 'TSSatisfiesExpression', 'TSTypeAssertion', ({ expression }) => {
      return expression === identifier;
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether an identifier sits in a type, which TypeScript erases before the function is sent.
 */
const isTypePosition = (identifier: ESTree.Node): boolean => {
  return pipe(identifier.parent?.type ?? '', String.startsWith('TS')) && !isWrappedValue(identifier);
};

/**
 * Whether a reference reads a binding that the file declares outside the function it sits in: an import, a module
 * constant or a function of the module, none of which exist in the page.
 */
const readsModuleBinding = ({ identifier, resolved }: Reference): boolean => {
  return !isTypePosition(identifier) && Option.exists(Option.fromNullishOr(resolved), isDeclared);
};

/**
 * Reports each reference of a function that reaches outside it to a binding of the module.
 */
const reportOutsideReferences = (context: Context, page: PageFunction): void => {
  Array.forEach(Array.filter(context.sourceCode.getScope(page).through, readsModuleBinding), ({ identifier }) => {
    context.report({
      data: {
        name: identifier.name,
      },
      messageId: 'moduleBinding',
      node: identifier,
    });
  });
};

/**
 * Whether the call sends a function to the page.
 */
const isPageCall = (node: ESTree.CallExpression): boolean => {
  return Match.value(node.callee).pipe(
    Match.discriminator('type')('MemberExpression', (member) => {
      return Option.exists(memberName(member), (name) => {
        return HashSet.has(PAGE_METHODS, name);
      });
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether no function encloses the function.
 */
const isOutermost = (node: PageFunction): boolean => {
  return !Array.some(ancestorsBelowProgram(node), isRuntimeFunction);
};

/**
 * The rule options: whether to check every function of the file, as in a file made of in-page functions.
 */
const readOptions = ruleOptions(
  Schema.Struct({
    everyFunction: Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(false))),
  }),
);

/**
 * Rejects a function sent to the page that uses an import or a constant of its module. Playwright sends the function's
 * source text, so its module scope does not exist there and the first use throws a `ReferenceError`.
 */
export const noImportInPageFunction = defineRule({
  create: (context) => {
    const everyFunction = readOptions(context.options[0]).everyFunction;

    /**
     * Reports the module bindings a function uses.
     */
    const check = (node: PageFunction) => {
      reportOutsideReferences(context, node);
    };

    return {
      ArrowFunctionExpression: (node) => {
        if (everyFunction && isOutermost(node)) {
          check(node);
        }
      },
      CallExpression: (node) => {
        if (!isPageCall(node)) {
          return;
        }

        Array.forEach(node.arguments, (argument) => {
          Option.match(functionOf(context, argument), {
            onNone: Function.constVoid,
            onSome: check,
          });
        });
      },
      FunctionDeclaration: (node) => {
        if (everyFunction && isOutermost(node)) {
          check(node);
        }
      },
    };
  },
  meta: {
    defaultOptions: [
      {
        everyFunction: false,
      },
    ],
    docs: {
      description: 'Disallow a function sent to the page from using an import or a constant of its module.',
    },
    messages: {
      moduleBinding: '`{{name}}` is declared in this module, but Playwright sends this function to the page as source text, so it does not exist there. Pass the value as an argument, or declare it inside the function.',
    },
    schema: [
      {
        additionalProperties: false,
        properties: {
          everyFunction: {
            type: 'boolean',
          },
        },
        type: 'object',
      },
    ],
    type: 'problem',
  },
});
