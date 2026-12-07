import { Array, Option, pipe, Predicate } from 'effect';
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
 * The tags a `catchTag` argument names: a string literal, or an array of them; none for anything else (a name or a
 * call, whose value the rule cannot read).
 */
export const staticTags = (node: ESTree.Node): Option.Option<readonly string[]> => {
  const tag = unwrapSyntax(node);

  if (isStringLiteral(tag)) {
    return Option.some([tag.value]);
  }

  if (tag.type !== 'ArrayExpression') {
    return Option.none();
  }

  return Option.all(
    Array.map(tag.elements, (element) => {
      return Option.flatMap(Option.fromNullishOr(element), (item) => {
        return Option.liftPredicate(unwrapSyntax(item), isStringLiteral);
      });
    }),
  ).pipe(
    Option.map((literals) => {
      return Array.map(literals, (literal) => {
        return literal.value;
      });
    }),
  );
};

/**
 * Whether an argument names `'PlatformError'`: the string literal, or an array of tags holding it
 * (`Effect.catchTag(['ParseError', 'PlatformError'], …)`).
 */
export const isPlatformErrorTag = (node: ESTree.Node): boolean => {
  return Option.exists(staticTags(node), Array.contains(PLATFORM_ERROR_TAG));
};

/**
 * Whether the fallback a catch handler takes last (the handler of every error it does not name) recovers: it is given
 * and does not fail on every path. A missing fallback, and an `undefined` passed for it, recover nothing.
 */
export const fallbackRecovers = (references: References, fallback: ESTree.Node | undefined): boolean => {
  if (Predicate.isUndefined(fallback)) {
    return false;
  }

  const unwrapped = unwrapSyntax(fallback);

  if (unwrapped.type === 'Identifier' && unwrapped.name === 'undefined') {
    return false;
  }

  return !handlerFails(references, fallback);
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
 * Whether a call is `Effect.catchReason('PlatformError', reason, handler, fallback?)` whose handler of the `Unknown`
 * reason recovers, or whose fallback does, its arguments starting at the given position.
 */
const catchReasonRecovers = (references: References, call: ESTree.CallExpression, start: number): boolean => {
  const isUnknown = Option.exists(Array.get(call.arguments, start + 1), (reason) => {
    return isStringLiteral(reason) && reason.value === UNKNOWN_REASON;
  });

  const unknownHandlerRecovers = Option.exists(Array.get(call.arguments, start + 2), (handler) => {
    return !handlerFails(references, handler);
  });

  if (isUnknown && unknownHandlerRecovers) {
    return true;
  }

  return fallbackRecovers(references, call.arguments[start + 3]);
};

/**
 * Whether a call is `Effect.catchReason('PlatformError', …)` or `Effect.catchReasons('PlatformError', …)` that recovers
 * a reason it should not, its arguments starting at the given position (1 when the effect comes first): the handler of
 * the `Unknown` reason (the catch-all for every errno the adapter does not map) recovers, or the fallback does, which
 * answers every reason the handler did not name.
 */
export const recoversUnmeantReasons = (references: References, call: ESTree.CallExpression, start: number): boolean => {
  if (!Option.exists(Array.get(call.arguments, start), isPlatformErrorTag)) {
    return false;
  }

  if (isReferenceTo(references, call.callee, ['Effect.catchReasons'])) {
    return recovers(references, call.arguments[start + 1], UNKNOWN_REASON) || fallbackRecovers(references, call.arguments[start + 2]);
  }

  return isReferenceTo(references, call.callee, ['Effect.catchReason']) && catchReasonRecovers(references, call, start);
};
