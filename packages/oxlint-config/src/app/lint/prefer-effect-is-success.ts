import { Array, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { staticKeyName } from '../../shared/lib/static-name.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The constant `true` of Effect's `Function` module.
 */
const CONST_TRUE = ['Function.constTrue'];

/**
 * The constant `false` of Effect's `Function` module.
 */
const CONST_FALSE = ['Function.constFalse'];

/**
 * The value of one handler of a handlers object, none when it has no such property.
 */
const handler = (handlers: ESTree.ObjectExpression, name: string): Option.Option<ESTree.Node> => {
  return Array.findFirst(handlers.properties, (property) => {
    if (property.type !== 'Property' || !Option.contains(staticKeyName(property), name)) {
      return Option.none();
    }

    return Option.some(property.value);
  });
};

/**
 * Whether a handler is one of the given references, such as `Function.constTrue`.
 */
const isHandler = (references: References, found: Option.Option<ESTree.Node>, paths: readonly string[]): boolean => {
  return Option.exists(found, (node) => {
    return isReferenceTo(references, unwrapSyntax(node), paths);
  });
};

/**
 * Whether a handlers object is written as plain properties only, without spreading another object whose handlers the
 * rule cannot see.
 */
const isPlainHandlers = (node: ESTree.Node): node is ESTree.ObjectExpression => {
  return (
    node.type === 'ObjectExpression' &&
    Array.every(node.properties, (property) => {
      return property.type === 'Property';
    })
  );
};

/**
 * The message a handlers object of `Effect.match` earns: `isSuccess` when it answers `true` on success and `false` on
 * failure, `isFailure` for the reverse, none otherwise.
 */
const booleanFold = (references: References, argument: ESTree.Node): Option.Option<'isFailure' | 'isSuccess'> => {
  const handlers = unwrapSyntax(argument);

  if (!isPlainHandlers(handlers)) {
    return Option.none();
  }

  const onSuccess = handler(handlers, 'onSuccess');
  const onFailure = handler(handlers, 'onFailure');

  if (isHandler(references, onSuccess, CONST_TRUE) && isHandler(references, onFailure, CONST_FALSE)) {
    return Option.some('isSuccess');
  }

  if (isHandler(references, onSuccess, CONST_FALSE) && isHandler(references, onFailure, CONST_TRUE)) {
    return Option.some('isFailure');
  }

  return Option.none();
};

/**
 * Requires `Effect.isSuccess` (or `Effect.isFailure`) where `Effect.match` only folds an effect's outcome into `true`
 * and `false` with `Function.constTrue` and `Function.constFalse`: the named function asks the question the match spells
 * out, and like the match it lets a defect fail.
 */
export const preferEffectIsSuccess = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        if (!isReferenceTo(references, node.callee, ['Effect.match'])) {
          return;
        }

        const found = pipe(
          Array.last(node.arguments),
          Option.flatMap((argument) => {
            return booleanFold(references, argument);
          }),
        );

        if (Option.isNone(found)) {
          return;
        }

        context.report({
          messageId: found.value,
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require `Effect.isSuccess` or `Effect.isFailure` where `Effect.match` only folds the outcome into `true` and `false`.',
    },
    messages: {
      isFailure: 'Write `Effect.isFailure(effect)` instead of `Effect.match` with `onFailure: Function.constTrue` and `onSuccess: Function.constFalse`.',
      isSuccess:
        'Write `Effect.isSuccess(effect)` instead of `Effect.match` with `onFailure: Function.constFalse` and `onSuccess: Function.constTrue`. For a Promise: `Effect.tryPromise({ catch, try })`, then `Effect.catchIf` to `Effect.die` every rejection but the expected one, then `Effect.isSuccess`, so a crash still fails as a crash.',
    },
    type: 'suggestion',
  },
});
