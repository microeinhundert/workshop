import { Array, Boolean, Function, Match, Option, pipe } from 'effect';
import type { Definition, ESTree } from 'vite-plus/lint/plugins';

import { isMemberNamed, memberName } from './member-name.ts';
import { isNodeOfType, isRuntimeFunction } from './node-types.ts';
import { isReferenceTo, type References } from './references.ts';
import { resolveVariable } from './scope.ts';
import { staticKeyName } from './static-name.ts';
import { unwrapSyntax } from './typed-wrappers.ts';

/**
 * The name the `FileSystem` service is bound to, as the house rule `house/service-binding-name` writes it.
 */
const FILE_SYSTEM_NAME = 'fileSystem';

/**
 * The method that answers whether a path exists. It maps `NotFound` to `false` itself, so a handler after it that turns
 * its remaining failures into `false` reads an unreadable path as absent, like `test -e`: a deliberate choice, left
 * alone.
 */
const ANSWERING_METHOD = 'exists';

/**
 * The tag of the file system service, as a reference reads it.
 */
const FILE_SYSTEM_TAG = ['FileSystem.FileSystem'];

/**
 * The methods that hand the service to a callback: `FileSystem.FileSystem.use(callback)`.
 */
const USE_METHODS = ['FileSystem.FileSystem.use', 'FileSystem.FileSystem.useSync'];

/**
 * The expression a handler function returns: its expression body, or the argument of the first `return` of its block.
 */
export const returnedExpression = (handler: ESTree.Node): Option.Option<ESTree.Node> => {
  if (handler.type !== 'ArrowFunctionExpression' && handler.type !== 'FunctionExpression') {
    return Option.none();
  }

  return Option.flatMap(Option.fromNullishOr(handler.body), (body): Option.Option<ESTree.Node> => {
    if (body.type !== 'BlockStatement') {
      return Option.some(body);
    }

    return pipe(
      body.body,
      Array.findFirst((statement) => {
        return statement.type === 'ReturnStatement';
      }),
      Option.flatMapNullishOr((statement) => {
        return statement.argument;
      }),
    );
  });
};

/**
 * The definition a name is bound by, as the scope of the file resolves it.
 */
const definitionOf = (references: References, identifier: ESTree.Node): Option.Option<Definition> => {
  return pipe(
    Option.liftPredicate(identifier, isNodeOfType('Identifier')),
    Option.flatMap((name) => {
      return resolveVariable(references.sourceCode, name);
    }),
    Option.flatMap((variable) => {
      return Array.head(variable.defs);
    }),
  );
};

/**
 * The tag a `yield*` delegates to.
 */
const delegatedTag = (node: ESTree.Node): Option.Option<ESTree.Node> => {
  return Match.value(unwrapSyntax(node)).pipe(
    Match.discriminator('type')('YieldExpression', (yielded) => {
      return pipe(
        Option.liftPredicate(yielded, ({ delegate }) => {
          return delegate;
        }),
        Option.flatMapNullishOr(({ argument }) => {
          return argument;
        }),
      );
    }),
    Match.orElse(Option.none<ESTree.Node>),
  );
};

/**
 * Whether an expression is `yield* FileSystem.FileSystem`, which hands the service over.
 */
const yieldsFileSystem = (references: References, node: ESTree.Node | null | undefined): boolean => {
  return pipe(
    Option.fromNullishOr(node),
    Option.flatMap(delegatedTag),
    Option.exists((tag) => {
      return isReferenceTo(references, tag, FILE_SYSTEM_TAG);
    }),
  );
};

/**
 * Whether a definition is `const files = yield* FileSystem.FileSystem`.
 */
const bindsByYield = (references: References, definition: Definition): boolean => {
  return pipe(
    Option.liftPredicate(definition.node, isNodeOfType('VariableDeclarator')),
    Option.exists((declarator) => {
      return declarator.id === definition.name && yieldsFileSystem(references, declarator.init);
    }),
  );
};

/**
 * Whether a definition is the first parameter of the callback of `FileSystem.FileSystem.use(…)`.
 */
const bindsByUse = (references: References, definition: Definition): boolean => {
  const { node } = definition;

  if (!isRuntimeFunction(node) || node.parent.type !== 'CallExpression') {
    return false;
  }

  if (!isReferenceTo(references, node.parent.callee, USE_METHODS)) {
    return false;
  }

  return Option.exists(Array.head(node.params), (parameter) => {
    return parameter === definition.name;
  });
};

/**
 * Whether a definition binds the whole service, by a `yield*` of its tag or by the callback of its `use`.
 */
const bindsFileSystem = (references: References, definition: Definition): boolean => {
  return Boolean.some([bindsByYield(references, definition), bindsByUse(references, definition)]);
};

/**
 * The binding a property of a destructuring pattern declares: its value, or the target of a default.
 */
const boundName = (property: ESTree.Node): Option.Option<ESTree.Node> => {
  if (property.type !== 'Property') {
    return Option.none();
  }

  if (property.value.type !== 'AssignmentPattern') {
    return Option.some(property.value);
  }

  return Option.some(property.value.left);
};

/**
 * The method of the service a name binds when it is destructured from it (`realPath` of
 * `const { realPath } = yield* FileSystem.FileSystem`, or `stat` of `{ stat: status }`).
 */
const destructuredMethod = (references: References, definition: Definition): Option.Option<string> => {
  const { node } = definition;

  if (node.type !== 'VariableDeclarator' || node.id.type !== 'ObjectPattern') {
    return Option.none();
  }

  if (!yieldsFileSystem(references, node.init)) {
    return Option.none();
  }

  return pipe(
    node.id.properties,
    Array.findFirst((property) => {
      return Option.contains(boundName(property), definition.name);
    }),
    Option.flatMap(Option.liftPredicate(isNodeOfType('Property'))),
    Option.flatMap(staticKeyName),
  );
};

/**
 * Whether an expression names the file system service: `fileSystem`, a member `<owner>.fileSystem`, or a name bound by
 * `yield* FileSystem.FileSystem` or by the callback of its `use`, whatever it is called.
 */
const isFileSystem = (references: References, node: ESTree.Node): boolean => {
  return Match.value(unwrapSyntax(node)).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return Boolean.some([
        identifier.name === FILE_SYSTEM_NAME,
        Option.exists(definitionOf(references, identifier), (definition) => {
          return bindsFileSystem(references, definition);
        }),
      ]);
    }),
    Match.discriminator('type')('MemberExpression', (member) => {
      return Option.contains(memberName(member), FILE_SYSTEM_NAME);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a node is a call of the method `exists`, which maps `NotFound` to `false` itself.
 */
const isAnsweringCall = (node: ESTree.Node): boolean => {
  const call = unwrapSyntax(node);

  if (call.type !== 'CallExpression' || call.callee.type !== 'MemberExpression') {
    return false;
  }

  return isMemberNamed(call.callee, ANSWERING_METHOD);
};

/**
 * Whether a call is `FileSystem.FileSystem.use(callback)` whose callback does not just answer `exists`.
 */
const isUseCall = (references: References, call: ESTree.CallExpression): boolean => {
  if (!isReferenceTo(references, call.callee, USE_METHODS)) {
    return false;
  }

  const answers = pipe(Array.head(call.arguments), Option.flatMap(returnedExpression), Option.exists(isAnsweringCall));

  return !answers;
};

/**
 * Whether a call is a method of a binding of the service (`files.readDirectory(folder)`) other than `exists`.
 */
const isMethodCall = (references: References, call: ESTree.CallExpression): boolean => {
  const { callee } = call;

  if (callee.type !== 'MemberExpression' || isMemberNamed(callee, ANSWERING_METHOD)) {
    return false;
  }

  return isFileSystem(references, callee.object);
};

/**
 * Whether a call is of a method destructured from the service (`realPath(file)`) other than `exists`.
 */
const isDestructuredCall = (references: References, call: ESTree.CallExpression): boolean => {
  return pipe(
    definitionOf(references, call.callee),
    Option.flatMap((definition) => {
      return destructuredMethod(references, definition);
    }),
    Option.exists((method) => {
      return method !== ANSWERING_METHOD;
    }),
  );
};

/**
 * Whether a node is a call of a method of the file system service: `fileSystem.readDirectory(folder)`, the same on any
 * binding of the service, a method destructured from it, or a read inside `FileSystem.FileSystem.use(…)`.
 */
export const isFileSystemCall = (references: References, node: ESTree.Node): boolean => {
  const call = unwrapSyntax(node);

  if (call.type !== 'CallExpression') {
    return false;
  }

  return Boolean.some([isMethodCall(references, call), isDestructuredCall(references, call), isUseCall(references, call)]);
};
