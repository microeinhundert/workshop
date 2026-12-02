import { Array, Function, HashSet, Match, Option, Predicate } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { memberName } from '../../shared/lib/member-name.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { globalReferences, packageReferences, referencePath, type References } from '../../shared/lib/references.ts';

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
 * The methods every function has that invoke it with an explicit receiver and arguments: `push.call(items, 1)`,
 * `Object.assign.apply(null, [target, source])`.
 */
const INVOKERS = HashSet.make('apply', 'call');

/**
 * The packages whose namespace functions return new data rather than mutate a receiver: `effect` and `@effect/ui`.
 */
const NON_MUTATING_PACKAGES = ['effect', '@effect/ui'];

/**
 * What the rule resolves a callee against: the imports of the Effect packages, whose namespace functions
 * (`Array.reverse(items)`, `Router.push(route)`) return new data rather than mutate a receiver, and the globals, whose
 * mutating functions it knows by path.
 */
interface Lookups {
  readonly context: Context;
  readonly effect: References;
  readonly globals: References;
}

/**
 * The nearest enclosing function of any kind. An arrow inherits `this`, but it runs whenever it is called, so a write
 * in it is no initialization even inside a constructor.
 */
const enclosingFunction = (node: ESTree.Node): Option.Option<ESTree.Node> => {
  return Option.flatMap(Option.fromNullishOr(node.parent), (parent) => {
    return Match.value(parent).pipe(
      Match.withReturnType<Option.Option<ESTree.Node>>(),
      Match.discriminator('type')('ArrowFunctionExpression', 'FunctionDeclaration', 'FunctionExpression', (owner) => {
        return Option.some(owner);
      }),
      Match.discriminator('type')('Program', () => {
        return Option.none();
      }),
      Match.orElse(enclosingFunction),
    );
  });
};

/**
 * Whether a member expression is `this.field` directly inside a class constructor, which initializes the instance
 * before any other code can observe it.
 */
const isConstructorInitialization = (member: ESTree.MemberExpression): boolean => {
  return Match.value(member.object).pipe(
    Match.discriminator('type')('ThisExpression', () => {
      return Option.exists(enclosingFunction(member), ({ parent }) => {
        return parent?.type === 'MethodDefinition' && parent.kind === 'constructor';
      });
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a callee is a global function that writes to its first argument (`Object.assign`), however it is spelled:
 * `Object['assign']`, `globalThis.Object.assign` or a destructured `assign`.
 */
const isMutatingFunction = (lookups: Lookups, callee: ESTree.Node): boolean => {
  return Option.exists(referencePath(lookups.globals, callee), (path) => {
    return HashSet.has(MUTATING_FUNCTIONS, path);
  });
};

/**
 * Whether a write target is missing or may already be referenced by other code, unlike a fresh literal or instance.
 */
const isSharedTarget = (target: Option.Option<ESTree.Node>): boolean => {
  return !Option.exists(target, (node) => {
    return HashSet.has(FRESH_VALUES, node.type);
  });
};

/**
 * Name of an in-place array method read from a receiver that is not an import of an Effect package (`items.push`,
 * `items['push']`), or none.
 */
const mutatingMethodName = (lookups: Lookups, callee: ESTree.MemberExpression): Option.Option<string> => {
  if (Option.isSome(referencePath(lookups.effect, callee.object))) {
    return Option.none();
  }

  return Option.filter(memberName(callee), (name) => {
    return HashSet.has(MUTATING_METHODS, name);
  });
};

/**
 * The argument a mutating function invoked through `.call` or `.apply` writes to: the one after the receiver, or the
 * first element of the argument list `apply` takes; none when the list is not written out.
 */
const invokedTarget = (call: ESTree.CallExpression, invoker: string): Option.Option<ESTree.Node> => {
  const second = Array.get(call.arguments, 1);

  return Match.value(invoker).pipe(
    Match.when('call', Function.constant(second)),
    Match.orElse(() => {
      return Option.flatMap(Option.filter(second, isNodeOfType('ArrayExpression')), (list) => {
        return Option.flatMapNullishOr(Array.get(list.elements, 0), Function.identity);
      });
    }),
  );
};

/**
 * Reports a call of the in-place array method it names, if it names one.
 */
const reportMutatingMethod = (lookups: Lookups, call: ESTree.CallExpression, method: Option.Option<string>) => {
  if (Option.isNone(method)) {
    return;
  }

  lookups.context.report({
    data: {
      method: method.value,
    },
    messageId: 'mutatingMethod',
    node: call,
  });
};

/**
 * The browser objects a test cannot replace by writing to them.
 */
const BROWSER_GLOBALS = HashSet.make('document', 'globalThis', 'location', 'navigator', 'self', 'window');

/**
 * Whether a node is a browser global or a member read from one (`navigator`, `navigator.clipboard`).
 */
const isBrowserGlobal = (node: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('MemberExpression', ({ object }) => {
      return isBrowserGlobal(object);
    }),
    Match.discriminator('type')('Identifier', ({ name }) => {
      return HashSet.has(BROWSER_GLOBALS, name);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The diagnostic of a write through a global function: the layer seam to take a browser global through when the target
 * is one, the plain advice otherwise.
 */
const mutatingFunctionMessage = (target: Option.Option<ESTree.Node>): 'browserGlobal' | 'mutatingFunction' => {
  if (Option.exists(target, isBrowserGlobal)) {
    return 'browserGlobal';
  }

  return 'mutatingFunction';
};

/**
 * Reports a call through `.call` or `.apply` of a mutating function (`Object.assign.call(null, target, source)`) or
 * of an in-place array method (`Array.prototype.push.call(items, 1)`).
 */
const checkInvocation = (lookups: Lookups, call: ESTree.CallExpression, callee: ESTree.MemberExpression) => {
  const invoker = Option.filter(memberName(callee), (name) => {
    return HashSet.has(INVOKERS, name);
  });

  if (Option.isNone(invoker)) {
    return;
  }

  if (isMutatingFunction(lookups, callee.object)) {
    if (isSharedTarget(invokedTarget(call, invoker.value))) {
      lookups.context.report({
        messageId: mutatingFunctionMessage(invokedTarget(call, invoker.value)),
        node: call,
      });
    }

    return;
  }

  reportMutatingMethod(
    lookups,
    call,
    Option.flatMap(Option.liftPredicate(callee.object, isNodeOfType('MemberExpression')), (method) => {
      return mutatingMethodName(lookups, method);
    }),
  );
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
 * Reports a call that writes to an existing object or array: a mutating global function on a shared first argument,
 * an in-place array method, or either invoked through `.call` or `.apply`.
 */
const checkCall = (lookups: Lookups, call: ESTree.CallExpression) => {
  if (isMutatingFunction(lookups, call.callee) && isSharedTarget(Array.head(call.arguments))) {
    lookups.context.report({
      messageId: mutatingFunctionMessage(Array.head(call.arguments)),
      node: call,
    });
  }

  const callee = Option.liftPredicate(call.callee, isNodeOfType('MemberExpression'));

  if (Option.isNone(callee)) {
    return;
  }

  reportMutatingMethod(lookups, call, mutatingMethodName(lookups, callee.value));
  checkInvocation(lookups, call, callee.value);
};

/**
 * Reports a `delete`, which removes a key from an existing object.
 */
const checkDelete = (context: Context, node: ESTree.UnaryExpression) => {
  if (node.operator === 'delete') {
    context.report({
      messageId: 'delete',
      node,
    });
  }
};

/**
 * The lookups of a file: its context, the imports of the Effect packages and its globals.
 */
const makeLookups = (context: Context): Lookups => {
  return {
    context,
    effect: packageReferences(context.sourceCode, ...NON_MUTATING_PACKAGES),
    globals: globalReferences(context.sourceCode),
  };
};

/**
 * Forbids in-place mutation of data: writes to object members (`a.b = …`, `a[i] += …`, `a.b++`, `[a.b] = pair`,
 * `for (a.b of items)`), `delete`, global
 * functions that write to a shared first argument (`Object.assign(target, …)`) and in-place array methods
 * (`push`, `sort`, `splice`, …). New data is derived instead, and state that must change over time lives in an Effect
 * container (`Ref`, `MutableRef`, `MutableHashMap`), whose namespace function calls are not member writes.
 * Assigning `this.field` directly inside a class constructor is allowed, since it initializes the instance; an arrow
 * in the constructor runs whenever it is called, so its writes are mutations. The global functions are recognised
 * however they are spelled (`Object['assign']`, `globalThis.Object.assign`, a destructured `assign`, `.call` and
 * `.apply`), and only an import of an Effect package counts as a module whose `reverse` or `push` returns new data.
 */
export const noMutation = defineRule({
  create: (context) => {
    const lookups = makeLookups(context);

    return {
      AssignmentExpression: (node) => {
        checkWrite(context, node.left);
      },
      CallExpression: (node) => {
        checkCall(lookups, node);
      },
      ForInStatement: (node) => {
        checkWrite(context, node.left);
      },
      ForOfStatement: (node) => {
        checkWrite(context, node.left);
      },
      UnaryExpression: (node) => {
        checkDelete(context, node);
      },
      UpdateExpression: (node) => {
        checkWrite(context, node.argument);
      },
    };
  },
  meta: {
    messages: {
      browserGlobal: 'A test cannot stub a browser global. Take it through a layer seam that reads it from a thunk, as `Clipboard.layerFrom(() => navigator.clipboard)` does, and pass a scripted thunk in the test (`docs/conventions.md`, Browser globals).',
      delete: 'Do not delete properties; derive a new object without the key (`Struct.omit`, `Record.remove`).',
      memberWrite: 'Do not write to object members; derive a new value, or keep changing state in an Effect `Ref` or `MutableRef`.',
      mutatingFunction: 'Do not write to an existing object through a global function; build a new object instead (`{ ...source, key }`).',
      mutatingMethod: 'Do not call the in-place array method `{{method}}`; use the non-mutating `Array` functions of Effect.',
    },
  },
});
