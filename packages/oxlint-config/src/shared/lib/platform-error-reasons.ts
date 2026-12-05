import { Array, Option, pipe } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { handlerFails } from './failing-handlers.ts';
import { isNodeOfType } from './node-types.ts';
import { isReferenceTo, type References } from './references.ts';
import { staticKeyName } from './static-name.ts';
import { isStringLiteral } from './tagged-values.ts';
import { unwrapSyntax } from './typed-wrappers.ts';

/**
 * The tag of the error every `FileSystem` failure is: `catchTag` of it recovers every reason.
 */
export const PLATFORM_ERROR_TAG = 'PlatformError';

/**
 * The reason of a `PlatformError` that stands for every errno the file system adapter does not map.
 */
const UNKNOWN_REASON = 'Unknown';

/**
 * Whether an argument is the string literal `'PlatformError'`.
 */
export const isPlatformErrorTag = (node: ESTree.Node): boolean => {
  return isStringLiteral(node) && node.value === PLATFORM_ERROR_TAG;
};

/**
 * The handler an options object (`{ onFailure, onSuccess }`, `{ PlatformError: … }`) holds under a key.
 */
export const handlerNamed = (options: ESTree.Node | undefined, name: string): Option.Option<ESTree.Node> => {
  return pipe(
    Option.fromNullishOr(options),
    Option.map(unwrapSyntax),
    Option.filter((object) => {
      return object.type === 'ObjectExpression';
    }),
    Option.flatMap((object) => {
      return Array.findFirst(object.properties, (property) => {
        return property.type === 'Property' && Option.contains(staticKeyName(property), name);
      });
    }),
    Option.flatMap(Option.liftPredicate(isNodeOfType('Property'))),
    Option.map((property) => {
      return property.value;
    }),
  );
};

/**
 * Whether the handler under a key of an options object recovers at all (it does not return a failure).
 */
export const recovers = (references: References, options: ESTree.Node | undefined, name: string): boolean => {
  return Option.exists(handlerNamed(options, name), (handler) => {
    return !handlerFails(references, handler);
  });
};

/**
 * Whether a call is `Effect.catchReason('PlatformError', 'Unknown', …)` or `Effect.catchReasons('PlatformError', { Unknown: … })`
 * whose handler for the `Unknown` reason recovers, its arguments starting at the given position (1 when the effect comes
 * first).
 */
export const recoversUnknownReason = (references: References, call: ESTree.CallExpression, start: number): boolean => {
  if (!Option.exists(Array.get(call.arguments, start), isPlatformErrorTag)) {
    return false;
  }

  if (isReferenceTo(references, call.callee, ['Effect.catchReasons'])) {
    return recovers(references, call.arguments[start + 1], UNKNOWN_REASON);
  }

  if (!isReferenceTo(references, call.callee, ['Effect.catchReason'])) {
    return false;
  }

  const isUnknown = Option.exists(Array.get(call.arguments, start + 1), (reason) => {
    return isStringLiteral(reason) && reason.value === UNKNOWN_REASON;
  });

  return (
    isUnknown &&
    Option.exists(Array.get(call.arguments, start + 2), (handler) => {
      return !handlerFails(references, handler);
    })
  );
};
