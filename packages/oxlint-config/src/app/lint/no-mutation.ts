import { Array, Function, HashSet, Match, Option, Predicate } from 'effect';
import { type Context, defineRule, type ESTree, type Scope, type Variable } from 'vite-plus/lint/plugins';

import { memberName } from '../../shared/lib/member-name.ts';

/**
 * Array methods that modify their receiver in place.
 */
const MUTATING_METHODS = HashSet.make('copyWithin', 'fill', 'pop', 'push', 'reverse', 'shift', 'sort', 'splice', 'unshift');

/**
 * Global functions that write to the object passed as their first argument.
 */
const MUTATING_FUNCTIONS = HashSet.make('Object.assign', 'Object.defineProperties', 'Object.defineProperty', 'Object.setPrototypeOf', 'Reflect.defineProperty', 'Reflect.deleteProperty', 'Reflect.set', 'Reflect.setPrototypeOf');

/**
 * Expressions that always evaluate to a new object, which no other reference can observe yet.
 */
const FRESH_VALUES = HashSet.make('ArrayExpression', 'NewExpression', 'ObjectExpression');

/**
 * The variable a name refers to, looked up from a scope outwards.
 */
const resolveVariable = (scope: null | Scope, name: string): Option.Option<Variable> => {
  if (Predicate.isNull(scope)) {
    return Option.none();
  }

  return Option.orElse(Option.fromUndefinedOr(scope.set.get(name)), () => {
    return resolveVariable(scope.upper, name);
  });
};

/**
 * Whether an expression names an imported binding. Imports are modules (`Array`, `MutableHashMap`), so a call
 * such as `Array.reverse(items)` is a function call that returns new data, not a method mutating its receiver.
 */
const isImportBinding = (context: Context, node: ESTree.Expression): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return Option.exists(resolveVariable(context.sourceCode.getScope(identifier), identifier.name), (variable) => {
        return Array.some(variable.defs, (definition) => {
          return definition.type === 'ImportBinding';
        });
      });
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The nearest enclosing function that binds `this`; arrow functions inherit it and are skipped.
 */
const thisBinder = (node: ESTree.Node): Option.Option<ESTree.Function> => {
  return Match.value(node).pipe(
    Match.discriminators('type')({
      FunctionDeclaration: Option.some<ESTree.Function>,
      FunctionExpression: Option.some<ESTree.Function>,
      Program: () => {
        return Option.none<ESTree.Function>();
      },
    }),
    Match.orElse((inner) => {
      return thisBinder(inner.parent);
    }),
  );
};

/**
 * Whether a member expression is `this.field` inside a class constructor, which initializes the instance before
 * any other code can observe it.
 */
const isConstructorInitialization = (member: ESTree.MemberExpression): boolean => {
  return Match.value(member.object).pipe(
    Match.discriminator('type')('ThisExpression', () => {
      return Option.exists(thisBinder(member), ({ parent }) => {
        return parent.type === 'MethodDefinition' && parent.kind === 'constructor';
      });
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Qualified name of a static member call on a global object (`Object.assign`), or none.
 */
const globalFunctionName = (context: Context, callee: ESTree.MemberExpression): Option.Option<string> => {
  if (callee.computed || callee.object.type !== 'Identifier' || callee.property.type !== 'Identifier' || !context.sourceCode.isGlobalReference(callee.object)) {
    return Option.none();
  }

  return Option.some(`${callee.object.name}.${callee.property.name}`);
};

/**
 * Whether a call is a global function that writes to a first argument other code may already reference.
 */
const writesSharedArgument = (context: Context, call: ESTree.CallExpression, callee: ESTree.MemberExpression): boolean => {
  const isMutatingFunction = Option.exists(globalFunctionName(context, callee), (name) => {
    return HashSet.has(MUTATING_FUNCTIONS, name);
  });

  if (!isMutatingFunction) {
    return false;
  }

  return !Option.exists(Array.head(call.arguments), (target) => {
    return HashSet.has(FRESH_VALUES, target.type);
  });
};

/**
 * Name of an in-place array method called on a receiver that is not an imported module (`items.push`,
 * `items['push']`), or none.
 */
const mutatingMethodName = (context: Context, callee: ESTree.MemberExpression): Option.Option<string> => {
  if (isImportBinding(context, callee.object)) {
    return Option.none();
  }

  return Option.filter(memberName(callee), (name) => {
    return HashSet.has(MUTATING_METHODS, name);
  });
};

/**
 * The single write target a pattern wraps: a property's value, the target of a default or a rest argument.
 */
const wrappedTarget = (pattern: ESTree.Node): Option.Option<ESTree.Node> => {
  return Match.value(pattern).pipe(
    Match.discriminator('type')('Property', (property): Option.Option<ESTree.Node> => {
      return Option.some(property.value);
    }),
    Match.discriminator('type')('AssignmentPattern', (assignment): Option.Option<ESTree.Node> => {
      return Option.some(assignment.left);
    }),
    Match.discriminator('type')('RestElement', (rest): Option.Option<ESTree.Node> => {
      return Option.some(rest.argument);
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * Write targets nested one level inside a destructuring pattern. Holes in array patterns are `null`.
 */
const nestedTargets = (pattern: ESTree.Node): readonly (ESTree.Node | null)[] => {
  return Match.value(pattern).pipe(
    Match.discriminator('type')('ArrayPattern', (array): readonly (ESTree.Node | null)[] => {
      return array.elements;
    }),
    Match.discriminator('type')('ObjectPattern', (object): readonly (ESTree.Node | null)[] => {
      return object.properties;
    }),
    Match.orElse((wrapper) => {
      return Option.toArray(wrappedTarget(wrapper));
    }),
  );
};

/**
 * Object members a write target assigns, including those nested in destructuring patterns (`[a.b] = pair`,
 * `({ key: a.b } = source)`) and their defaults and rest elements.
 */
const writtenMembers = (target: ESTree.Node | null): readonly ESTree.MemberExpression[] => {
  if (Predicate.isNull(target)) {
    return [];
  }

  return Match.value(target).pipe(
    Match.discriminator('type')('MemberExpression', (member) => {
      return [member];
    }),
    Match.orElse((pattern) => {
      return Array.flatMap(nestedTargets(pattern), writtenMembers);
    }),
  );
};

/**
 * Reports every object member a write assigns, unless it initializes the instance in a constructor.
 */
const checkWrite = (context: Context, target: ESTree.Node) => {
  Array.forEach(writtenMembers(target), (member) => {
    if (!isConstructorInitialization(member)) {
      context.report({
        messageId: 'memberWrite',
        node: member,
      });
    }
  });
};

/**
 * Reports a member call that writes to an existing object or array.
 */
const checkMemberCall = (context: Context, call: ESTree.CallExpression, callee: ESTree.MemberExpression) => {
  if (writesSharedArgument(context, call, callee)) {
    context.report({
      messageId: 'mutatingFunction',
      node: call,
    });
  }

  const method = mutatingMethodName(context, callee);

  if (Option.isSome(method)) {
    context.report({
      data: {
        method: method.value,
      },
      messageId: 'mutatingMethod',
      node: call,
    });
  }
};

/**
 * The member expression a call invokes (`items.push`), or none for a plain call.
 */
const memberCallee = (call: ESTree.CallExpression): Option.Option<ESTree.MemberExpression> => {
  return Match.value(call.callee).pipe(
    Match.discriminator('type')('MemberExpression', Option.some<ESTree.MemberExpression>),
    Match.orElse(() => {
      return Option.none<ESTree.MemberExpression>();
    }),
  );
};

/**
 * Reports a call that writes to an existing object or array.
 */
const checkCall = (context: Context, call: ESTree.CallExpression) => {
  Option.match(memberCallee(call), {
    onNone: Function.constVoid,
    onSome: (callee) => {
      checkMemberCall(context, call, callee);
    },
  });
};

/**
 * Forbids in-place mutation of data: writes to object members (`a.b = …`, `a[i] += …`, `a.b++`, `[a.b] = pair`,
 * `for (a.b of items)`), `delete`, global
 * functions that write to a shared first argument (`Object.assign(target, …)`) and in-place array methods
 * (`push`, `sort`, `splice`, …). New data is derived instead, and state that must change over time lives in an Effect
 * container (`Ref`, `MutableRef`, `MutableHashMap`), whose namespace function calls are not member writes.
 * Assigning `this.field` inside a class constructor is allowed, since it initializes the instance.
 */
export const noMutation = defineRule({
  create: (context) => {
    return {
      AssignmentExpression: (node) => {
        checkWrite(context, node.left);
      },
      CallExpression: (node) => {
        checkCall(context, node);
      },
      ForInStatement: (node) => {
        checkWrite(context, node.left);
      },
      ForOfStatement: (node) => {
        checkWrite(context, node.left);
      },
      UnaryExpression: (node) => {
        if (node.operator === 'delete') {
          context.report({
            messageId: 'delete',
            node,
          });
        }
      },
      UpdateExpression: (node) => {
        checkWrite(context, node.argument);
      },
    };
  },
  meta: {
    messages: {
      delete: 'Do not delete properties; derive a new object without the key (`Struct.omit`, `Record.remove`).',
      memberWrite: 'Do not write to object members; derive a new value, or keep changing state in an Effect `Ref` or `MutableRef`.',
      mutatingFunction: 'Do not write to an existing object through a global function; build a new object instead (`{ ...source, key }`).',
      mutatingMethod: 'Do not call the in-place array method `{{method}}`; use the non-mutating `Array` functions of Effect.',
    },
  },
});
