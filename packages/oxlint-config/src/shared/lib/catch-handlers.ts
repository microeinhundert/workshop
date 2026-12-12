import { Array, Function, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isMemberNamed } from './member-name.ts';
import { isReferenceTo, type References } from './references.ts';
import { resolveVariable } from './scope.ts';
import { staticKeyName } from './static-name.ts';

/**
 * The calls whose `catch` option receives what the wrapped code threw or rejected with, an `unknown` by their
 * signature.
 */
const CATCHING_CALLS = ['Effect.try', 'Effect.tryPromise'];

/**
 * The `catch` exports of Effect's modules, whose handler receives the typed error, not a promise's `unknown`.
 */
const TYPED_CATCH_CALLS = ['Effect.catch', 'Stream.catch', 'Layer.catch', 'Channel.catch', 'Sink.catch', 'HttpClient.catch'];

/**
 * Whether a node is the call of `Effect.try` or `Effect.tryPromise` that an options object is handed to.
 */
const isCatchingCall = (references: References, call: ESTree.Node | null): boolean => {
  return call?.type === 'CallExpression' && isReferenceTo(references, call.callee, CATCHING_CALLS);
};

/**
 * Whether a node is the value of the `catch` option of an `Effect.try` or `Effect.tryPromise` call.
 */
const isCatchOptionValue = (references: References, node: ESTree.Node): boolean => {
  const { parent } = node;

  if (parent?.type !== 'Property' || parent.value !== node || !Option.contains(staticKeyName(parent), 'catch')) {
    return false;
  }

  return parent.parent?.type === 'ObjectExpression' && isCatchingCall(references, parent.parent.parent);
};

/**
 * Whether a node is a function declaration.
 */
const isFunctionDeclaration = (node: ESTree.Node): node is ESTree.Function => {
  return node.type === 'FunctionDeclaration';
};

/**
 * The identifier a function is bound to: its own name for a declaration, the name of the `const` it initialises.
 */
export const boundIdentifier = (fn: ESTree.Node): Option.Option<ESTree.BindingIdentifier> => {
  const { parent } = fn;

  if (parent?.type === 'VariableDeclarator' && parent.id.type === 'Identifier') {
    return Option.some(parent.id);
  }

  return Option.liftPredicate(fn, isFunctionDeclaration).pipe(
    Option.flatMapNullishOr(({ id }) => {
      return id;
    }),
  );
};

/**
 * Whether a binding is read, and only ever as the `catch` option of an `Effect.try` or `Effect.tryPromise` call.
 */
const isOnlyCatchHandler = (references: References, identifier: ESTree.BindingIdentifier): boolean => {
  const uses = Option.match(resolveVariable(references.sourceCode, identifier), {
    onNone: Function.constant([]),
    onSome: (variable) => {
      return Array.filter(variable.references, (reference) => {
        return reference.identifier !== identifier;
      });
    },
  });

  return (
    Array.isReadonlyArrayNonEmpty(uses) &&
    Array.every(uses, (use) => {
      return isCatchOptionValue(references, use.identifier);
    })
  );
};

/**
 * Whether a node is the first argument of a `.catch(…)` call, the callback of a promise's rejection: its parameter is
 * `unknown`, which `typescript/use-unknown-in-catch-callback-variable` requires it to say. The `catch` of an Effect
 * module is no such callback: its handler receives the typed error.
 */
const isPromiseCatchCallback = (references: References, node: ESTree.Node): boolean => {
  const { parent } = node;

  if (parent?.type !== 'CallExpression' || parent.arguments[0] !== node) {
    return false;
  }

  if (isReferenceTo(references, parent.callee, TYPED_CATCH_CALLS)) {
    return false;
  }

  return parent.callee.type === 'MemberExpression' && isMemberNamed(parent.callee, 'catch');
};

/**
 * Whether a function is a handler of the `catch` option of `Effect.try` or `Effect.tryPromise`: written there, or named
 * and used nowhere else; or the callback of a promise's `.catch(…)`, whatever its parameter is named. Its one parameter
 * is `unknown` by the signature of those calls, and the handler is where that value becomes a domain failure, so it is
 * not input left unparsed.
 */
export const isCatchHandler = (references: References, fn: ESTree.Node): boolean => {
  if (isCatchOptionValue(references, fn) || isPromiseCatchCallback(references, fn)) {
    return true;
  }

  return Option.exists(boundIdentifier(fn), (identifier) => {
    return isOnlyCatchHandler(references, identifier);
  });
};
