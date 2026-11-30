import { Array, Function, Match, Option, pipe, Predicate } from 'effect';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { isNodeOfType } from './node-types.ts';
import { pipeCall } from './pipe-calls.ts';
import { isReferenceTo, type References } from './references.ts';
import { resolveVariable } from './scope.ts';
import { unwrapTypedExpression } from './typed-wrappers.ts';

/**
 * The searches that read a table of entries by one of their fields.
 */
const ARRAY_SEARCHES = ['Array.findFirst'];

/**
 * The expression a search predicate returns: an arrow function's expression body, or the argument of its only `return`.
 */
const returnedValue = (predicate: ESTree.ArrowFunctionExpression): Option.Option<ESTree.Node> => {
  return Match.value(predicate.body).pipe(
    Match.withReturnType<Option.Option<ESTree.Node>>(),
    Match.discriminator('type')('BlockStatement', ({ body }) => {
      return pipe(
        Option.liftPredicate(body, Predicate.isTupleOf(1)),
        Option.flatMap(Array.head),
        Option.filter(isNodeOfType('ReturnStatement')),
        Option.flatMap(({ argument }) => {
          return Option.fromNullishOr<ESTree.Node | null>(argument);
        }),
      );
    }),
    Match.orElse((expression) => {
      return Option.some<ESTree.Node>(expression);
    }),
  );
};

/**
 * Whether a node reads a field of the named parameter: `entry.key`.
 */
const isFieldOf = (node: ESTree.Node, parameter: string): boolean => {
  return Match.value(unwrapTypedExpression(node)).pipe(
    Match.discriminator('type')('MemberExpression', ({ object }) => {
      return object.type === 'Identifier' && object.name === parameter;
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a node is a name or a member of a name (`key`, `props.key`): the key a search looks for, not a literal.
 */
const isKeyRead = (node: ESTree.Node): boolean => {
  return Match.value(unwrapTypedExpression(node)).pipe(
    Match.discriminator('type')('Identifier', Function.constTrue),
    Match.discriminator('type')('MemberExpression', ({ object }) => {
      return isKeyRead(object);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether one side of an equality reads a field of the entry and the other reads the key.
 */
const comparesFieldWithKey = (field: ESTree.Node, key: ESTree.Node, parameter: string): boolean => {
  if (!isFieldOf(field, parameter) || isFieldOf(key, parameter)) {
    return false;
  }

  return isKeyRead(key);
};

/**
 * Whether an expression is an equality of a field of the entry with a key, written in either order.
 */
const isKeyEquality = (value: ESTree.Node, parameter: string): boolean => {
  if (value.type !== 'BinaryExpression' || (value.operator !== '===' && value.operator !== '==')) {
    return false;
  }

  return comparesFieldWithKey(value.left, value.right, parameter) || comparesFieldWithKey(value.right, value.left, parameter);
};

/**
 * Whether a search predicate compares a field of its entry with a key: `(entry) => entry.scene === scene`.
 */
const isKeyedPredicate = (predicate: ESTree.Node): boolean => {
  if (predicate.type !== 'ArrowFunctionExpression') {
    return false;
  }

  return pipe(
    Array.head(predicate.params),
    Option.filter(isNodeOfType('Identifier')),
    Option.exists(({ name }) => {
      return Option.exists(returnedValue(predicate), (value) => {
        return isKeyEquality(value, name);
      });
    }),
  );
};

/**
 * Whether a declaration sits at the top of the module, exported or not.
 */
const isAtModuleScope = (declaration: ESTree.Node): boolean => {
  return Match.value(declaration.parent).pipe(
    Match.withReturnType<boolean>(),
    Match.when(
      {
        type: 'ExportNamedDeclaration',
      },
      ({ parent }) => {
        return parent?.type === 'Program';
      },
    ),
    Match.when(
      {
        type: 'Program',
      },
      Function.constTrue,
    ),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a declarator binds a module-scope `const` to an array literal.
 */
const isModuleArrayDeclarator = (declarator: ESTree.VariableDeclarator): boolean => {
  const declaration = declarator.parent;

  if (declaration.type !== 'VariableDeclaration' || declaration.kind !== 'const') {
    return false;
  }

  if (!isAtModuleScope(declaration)) {
    return false;
  }

  return Option.exists(Option.fromNullishOr(declarator.init), (initializer) => {
    return unwrapTypedExpression(initializer).type === 'ArrayExpression';
  });
};

/**
 * Whether an expression names a module-scope `const` array: the table a search reads.
 */
const isModuleArray = (sourceCode: SourceCode, node: ESTree.Node): boolean => {
  return pipe(
    Option.liftPredicate(unwrapTypedExpression(node), isNodeOfType('Identifier')),
    Option.flatMap((name) => {
      return resolveVariable(sourceCode, name);
    }),
    Option.flatMap((variable) => {
      return Array.head(variable.defs);
    }),
    Option.map(({ node: definition }) => {
      return definition;
    }),
    Option.filter(isNodeOfType('VariableDeclarator')),
    Option.exists(isModuleArrayDeclarator),
  );
};

/**
 * Whether a step of a pipe is `Array.findFirst(predicate)` with a keyed predicate.
 */
const isKeyedSearchStep = (references: References, step: ESTree.Node): boolean => {
  if (step.type !== 'CallExpression' || !isReferenceTo(references, step.callee, ARRAY_SEARCHES)) {
    return false;
  }

  return Predicate.isTupleOf(step.arguments, 1) && isKeyedPredicate(step.arguments[0]);
};

/**
 * Whether a call searches a module-scope array constant for the entry whose field equals a key: `Array.findFirst(TABLE,
 * (entry) => entry.key === key)`, or the step `Array.findFirst((entry) => entry.key === key)` of a pipe from `TABLE`.
 */
export const isKeyedArraySearch = (references: References, call: ESTree.CallExpression): boolean => {
  if (isReferenceTo(references, call.callee, ARRAY_SEARCHES)) {
    if (!Predicate.isTupleOf(call.arguments, 2)) {
      return false;
    }

    return isModuleArray(references.sourceCode, call.arguments[0]) && isKeyedPredicate(call.arguments[1]);
  }

  return Option.exists(pipeCall(references, call), ({ steps, value }) => {
    if (!isModuleArray(references.sourceCode, value)) {
      return false;
    }

    return Array.some(steps, (step) => {
      return isKeyedSearchStep(references, step);
    });
  });
};
