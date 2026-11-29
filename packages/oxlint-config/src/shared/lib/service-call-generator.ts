import { Array, Match, Option, type Predicate, RegExp } from 'effect';
import type { Context, ESTree } from 'vite-plus/lint/plugins';

import { isIdentifierNamed } from './identifier-named.ts';
import { memberName } from './member-name.ts';
import { isNodeOfType } from './node-types.ts';

/**
 * Whether an expression names a service class: an identifier or the last member of a path (`Digest.Digest`) that starts
 * with a capital followed by a lowercase letter (PascalCase), as a service class does, where an effect constant
 * (`currentCaller`, `STEPS`) does not.
 */
const isServiceReference = (node: ESTree.Node | null | undefined): boolean => {
  const name = Match.value(node).pipe(
    Match.when(
      {
        type: 'Identifier',
      },
      ({ name: identifier }) => {
        return Option.some(identifier);
      },
    ),
    Match.when(
      {
        type: 'MemberExpression',
      },
      (member) => {
        return memberName(member);
      },
    ),
    Match.orElse(Option.none<string>),
  );

  return Option.exists(name, (value) => {
    return /^\p{Lu}\p{Ll}/u.test(value);
  });
};

/**
 * Whether a node is a delegating yield, `yield* …`.
 */
const isDelegatingYield = (node: ESTree.Node | null | undefined): node is ESTree.YieldExpression => {
  return node?.type === 'YieldExpression' && node.delegate;
};

/**
 * Whether a declarator is initialized with `yield*` of a service reference.
 */
const yieldsService: Predicate.Predicate<ESTree.VariableDeclarator> = ({ init }) => {
  return isDelegatingYield(init) && isServiceReference(init.argument);
};

/**
 * Whether a call is made on a member of the named binding, `name.method(…)`.
 */
const isCallOnBinding = (name: string): Predicate.Predicate<ESTree.CallExpression> => {
  return ({ callee }) => {
    return callee.type === 'MemberExpression' && isIdentifierNamed(callee.object, name);
  };
};

/**
 * The service a statement binds with `const name = yield* Service;`, as the binding's name; none for any other
 * statement, and for a yield of a call, which does more than read a service.
 */
const boundService = (statement: ESTree.Node): Option.Option<string> => {
  if (statement.type !== 'VariableDeclaration' || statement.declarations.length !== 1) {
    return Option.none();
  }

  return Array.get(statement.declarations, 0).pipe(
    Option.filter(yieldsService),
    Option.flatMap(({ id }) => {
      return Option.liftPredicate(id, isNodeOfType('Identifier'));
    }),
    Option.map(({ name }) => {
      return name;
    }),
  );
};

/**
 * The call a statement returns with `return yield* name.method(…)` on the given binding, none for any other
 * statement.
 */
const returnedServiceCall = (statement: ESTree.Node, name: string): Option.Option<ESTree.CallExpression> => {
  return Option.liftPredicate(statement, isNodeOfType('ReturnStatement')).pipe(
    Option.flatMap(({ argument }) => {
      return Option.liftPredicate(argument, isDelegatingYield);
    }),
    Option.flatMapNullishOr(({ argument }) => {
      return argument;
    }),
    Option.filter((call): call is ESTree.CallExpression => {
      return isNodeOfType('CallExpression')(call) && isCallOnBinding(name)(call);
    }),
  );
};

/**
 * Whether the text of any argument mentions the name, which then needs the binding the generator makes.
 */
const mentionsName = (context: Context, call: ESTree.CallExpression, name: string): boolean => {
  const mention = new RegExp.RegExp(globalThis.String.raw`(?<![\p{L}\p{N}_$])${RegExp.escape(name)}(?![\p{L}\p{N}_$])`, 'u');

  return Array.some(call.arguments, (argument) => {
    return mention.test(context.sourceCode.getText(argument));
  });
};

/**
 * Whether the two statements of a generator bind a service and return one call of it, whose arguments do not use the
 * binding.
 */
export const isServiceCall = (context: Context, binding: ESTree.Node, returned: ESTree.Node): boolean => {
  return Option.exists(boundService(binding), (name) => {
    return Option.exists(returnedServiceCall(returned, name), (call) => {
      return !mentionsName(context, call, name);
    });
  });
};
