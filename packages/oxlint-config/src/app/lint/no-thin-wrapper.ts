import { Array, Boolean, Function, Match, Option, pipe, Predicate } from 'effect';
import { type Context, defineRule, type ESTree, type SourceCode } from 'vite-plus/lint/plugins';

import type { IdentifierNode } from '../../shared/lib/node-types.ts';
import { bindingNamedAt, isImportBinding, resolveVariable } from '../../shared/lib/scope.ts';

/**
 * A function the rule looks at: an arrow, a function expression or a declaration.
 */
type FunctionNode = ESTree.ArrowFunctionExpression | ESTree.Function;

/**
 * A name a function takes or a call passes on: its identifier, and whether it is the rest parameter or its spread.
 */
interface Forwardable {
  readonly name: string;
  readonly rest: boolean;
}

/**
 * The name of an identifier node, nothing for any other node.
 */
const identifierName = (node: ESTree.Node): Option.Option<string> => {
  return Match.value(node).pipe(
    Match.withReturnType<Option.Option<string>>(),
    Match.discriminator('type')('Identifier', ({ name }) => {
      return Option.some(name);
    }),
    Match.orElse(Option.none<string>),
  );
};

/**
 * The parameter as a name to forward, when it is a plain identifier or a rest identifier: no destructuring, no default.
 */
const forwardable = (parameter: ESTree.ParamPattern): Option.Option<Forwardable> => {
  return Match.value(parameter).pipe(
    Match.withReturnType<Option.Option<Forwardable>>(),
    Match.discriminator('type')('Identifier', ({ name }) => {
      return Option.some({
        name,
        rest: false,
      });
    }),
    Match.discriminator('type')('RestElement', ({ argument }) => {
      return Option.map(identifierName(argument), (name) => {
        return {
          name,
          rest: true,
        };
      });
    }),
    Match.orElse(Option.none<Forwardable>),
  );
};

/**
 * The argument as a forwarded name, when it is an identifier or the spread of one.
 */
const forwarded = (argument: ESTree.Argument): Option.Option<Forwardable> => {
  return Match.value(argument).pipe(
    Match.withReturnType<Option.Option<Forwardable>>(),
    Match.discriminator('type')('Identifier', ({ name }) => {
      return Option.some({
        name,
        rest: false,
      });
    }),
    Match.discriminator('type')('SpreadElement', (spread) => {
      return Option.map(identifierName(spread.argument), (name) => {
        return {
          name,
          rest: true,
        };
      });
    }),
    Match.orElse(Option.none<Forwardable>),
  );
};

/**
 * The expression a statement is or returns.
 */
const statementExpression = (statement: ESTree.Statement): Option.Option<ESTree.Expression> => {
  return Match.value(statement).pipe(
    Match.withReturnType<Option.Option<ESTree.Expression>>(),
    Match.discriminator('type')('ReturnStatement', ({ argument }) => {
      return Option.fromNullishOr(argument);
    }),
    Match.discriminator('type')('ExpressionStatement', ({ expression }) => {
      return Option.some(expression);
    }),
    Match.orElse(Option.none<ESTree.Expression>),
  );
};

/**
 * The expression a function body is: an expression body, or the one statement of a block.
 */
const bodyExpression = (body: NonNullable<FunctionNode['body']>): Option.Option<ESTree.Expression> => {
  return Match.value(body).pipe(
    Match.withReturnType<Option.Option<ESTree.Expression>>(),
    Match.discriminator('type')('BlockStatement', (block) => {
      const statements = block.body;

      if (!Predicate.isTupleOf(statements, 1)) {
        return Option.none<ESTree.Expression>();
      }

      return statementExpression(statements[0]);
    }),
    Match.orElse((expression) => {
      return Option.some(expression);
    }),
  );
};

/**
 * The call a function's body consists of, when it is not an optional call.
 */
const bodyCall = (node: FunctionNode): Option.Option<ESTree.CallExpression> => {
  return pipe(
    Option.fromNullishOr(node.body),
    Option.flatMap(bodyExpression),
    Option.filter((expression): expression is ESTree.CallExpression => {
      return expression.type === 'CallExpression' && !expression.optional;
    }),
  );
};

/**
 * The name a callee starts from: its identifier, or the root of a non-computed member chain. Nothing for a computed
 * member, `this` or any other callee, which the rule leaves alone.
 */
const calleeRoot = (callee: ESTree.Node): Option.Option<IdentifierNode> => {
  return Match.value(callee).pipe(
    Match.withReturnType<Option.Option<IdentifierNode>>(),
    Match.discriminator('type')('Identifier', (identifier) => {
      return Option.some(identifier);
    }),
    Match.discriminator('type')('MemberExpression', (member) => {
      if (member.computed) {
        return Option.none();
      }

      return calleeRoot(member.object);
    }),
    Match.orElse(Option.none<IdentifierNode>),
  );
};

/**
 * The names of constants by the house naming (`TABLE`, `WRITE_MARKER`).
 */
const CONSTANT_NAME = /^[A-Z][A-Z0-9_]*$/u;

/**
 * Whether an identifier names a value this module defines or an imported constant, not a namespace of functions.
 */
const isValueName = (sourceCode: SourceCode, identifier: IdentifierNode): boolean => {
  if (CONSTANT_NAME.test(identifier.name)) {
    return true;
  }

  return Option.isSome(resolveVariable(sourceCode, identifier)) && !isImportBinding(sourceCode, identifier);
};

/**
 * Whether the callee is a method of a value (`TABLE.get`, `PATTERN.test`): the function hides the table or the pattern
 * and may be passed as a callback, so it is no thin wrapper. A member of an import or a global (`Array.isArray`) is
 * another function, which callers can call directly.
 */
const isMethodOfValue = (sourceCode: SourceCode, callee: ESTree.Expression): boolean => {
  return (
    callee.type === 'MemberExpression' &&
    Option.exists(calleeRoot(callee), (root) => {
      return isValueName(sourceCode, root);
    })
  );
};

/**
 * Whether the call passes each parameter, spread for the rest parameter, in order and in the same count.
 */
const passesParameters = (call: ESTree.CallExpression, parameters: readonly Forwardable[]): boolean => {
  if (Array.isReadonlyArrayEmpty(parameters) || parameters.length !== call.arguments.length) {
    return false;
  }

  return Array.every(Array.zip(call.arguments, parameters), ([argument, parameter]) => {
    return Option.exists(forwarded(argument), ({ name, rest }) => {
      return name === parameter.name && rest === parameter.rest;
    });
  });
};

/**
 * Whether the function declares its return type (`value is Row`, `FetchStub`): it fixes a type the callee leaves open
 * or wide, so it is no plain forward.
 */
const hasReturnType = (node: FunctionNode): boolean => {
  return Predicate.isNotNullish(node.returnType);
};

/**
 * Whether an identifier is the callee of a call.
 */
const isCallee = (identifier: IdentifierNode): boolean => {
  const { parent } = identifier;

  return parent.type === 'CallExpression' && parent.callee === identifier;
};

/**
 * Whether the binding is read other than to call it: a function passed as a callback guards against the extra arguments
 * its caller adds, which the function it forwards to would receive.
 */
const isPassedAround = (sourceCode: SourceCode, reported: ESTree.Function | ESTree.VariableDeclarator): boolean => {
  return pipe(
    Option.fromNullishOr(reported.id),
    Option.flatMap(identifierName),
    Option.flatMap((name) => {
      return bindingNamedAt(sourceCode, reported, name);
    }),
    Option.exists(({ references }) => {
      return Array.some(references, (reference) => {
        return reference.isRead() && !isCallee(reference.identifier);
      });
    }),
  );
};

/**
 * Reports the function when its body only forwards its parameters, unchanged and in order, to a callee that reads none
 * of them.
 */
const reportThinWrapper = (context: Context, node: FunctionNode, reported: ESTree.Function | ESTree.VariableDeclarator): void => {
  if (Boolean.some([node.async, node.generator, Predicate.isNotNullish(node.typeParameters), hasReturnType(node)])) {
    return;
  }

  const parameters = pipe(Option.all(Array.map(node.params, forwardable)), Option.getOrElse(Function.constant<readonly Forwardable[]>([])));

  Option.match(bodyCall(node), {
    onNone: Function.constVoid,
    onSome: (call) => {
      const readsParameter = Option.exists(calleeRoot(call.callee), (root) => {
        return Array.some(parameters, ({ name }) => {
          return name === root.name;
        });
      });

      if (readsParameter || Option.isNone(calleeRoot(call.callee)) || isMethodOfValue(context.sourceCode, call.callee)) {
        return;
      }

      if (Predicate.isNotNullish(call.typeArguments) || !passesParameters(call, parameters) || isPassedAround(context.sourceCode, reported)) {
        return;
      }

      context.report({
        data: {
          callee: context.sourceCode.getText(call.callee),
        },
        messageId: 'thinWrapper',
        node: reported,
      });
    },
  });
};

/**
 * The arrow or function expression a declarator binds to an identifier.
 */
const boundFunction = (declarator: ESTree.VariableDeclarator): Option.Option<FunctionNode> => {
  if (declarator.id.type !== 'Identifier') {
    return Option.none<FunctionNode>();
  }

  return pipe(
    Option.fromNullishOr(declarator.init),
    Option.flatMap((init) => {
      return Match.value(init).pipe(
        Match.withReturnType<Option.Option<FunctionNode>>(),
        Match.discriminator('type')('ArrowFunctionExpression', 'FunctionExpression', (fn) => {
          return Option.some(fn);
        }),
        Match.orElse(Option.none<FunctionNode>),
      );
    }),
  );
};

/**
 * Reports a named function that only forwards its parameters to another function, in the same order and count: callers
 * can call that function directly. Reported are a `const` bound to an arrow or function expression and a function
 * declaration, in any scope, exported or not, whose body is one call that passes exactly the function's own parameters
 * (a rest parameter as `...rest`) to a callee that reads none of them. Not reported are inline callbacks (an arrow
 * passed as an argument, and a function itself passed around as a callback, which may guard against the extra arguments
 * the caller adds), functions with type parameters (they may fix generics) or a declared return type (they fix a type),
 * destructured or defaulted parameters, an added, dropped, reordered or transformed argument, a callee that is a
 * parameter or a member of one, or of `this`, a `new` call, an async or generator function, a function without
 * parameters, and the methods and properties of objects and classes, which satisfy an interface.
 */
export const noThinWrapper = defineRule({
  create: (context) => {
    return {
      FunctionDeclaration: (node) => {
        reportThinWrapper(context, node, node);
      },
      VariableDeclaration: (declaration) => {
        if (declaration.kind !== 'const') {
          return;
        }

        Array.forEach(declaration.declarations, (declarator) => {
          Option.match(boundFunction(declarator), {
            onNone: Function.constVoid,
            onSome: (node) => {
              reportThinWrapper(context, node, declarator);
            },
          });
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow a named function whose body only forwards its parameters to another function.',
    },
    messages: {
      thinWrapper: 'This function only forwards its parameters to `{{callee}}`. Call `{{callee}}` directly and delete the wrapper.',
    },
    type: 'suggestion',
  },
});
