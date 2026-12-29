import { Array, Option, pipe, Predicate, Record } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { writtenValue } from '../called-definition.ts';
import { isNodeOfType } from '../node-types.ts';
import { propertyValue } from '../property-value.ts';
import { isReferenceTo, type References } from '../references.ts';
import { staticString } from '../static-name.ts';
import { isBlind } from './blind-functions.ts';
import { fileSystemCallee } from './file-system-calls.ts';
import { pipeCall } from './pipe-calls.ts';
import { recovers, recoversBlind } from './recovering-handlers.ts';

/**
 * The handlers that turn every failure into a value without looking at it.
 */
const ALWAYS_SWALLOWING = ['Effect.ignore', 'Effect.ignoreCause', 'Effect.option', 'Effect.orElseSucceed'];

/**
 * The tag of the error every `FileSystem` failure is.
 */
const PLATFORM_ERROR_TAG = 'PlatformError';

/**
 * The reason of a `PlatformError` that stands for every errno the file system adapter does not map.
 */
const UNKNOWN_REASON = 'Unknown';

/**
 * The value an options object holds under a key.
 */
const valueNamed = (options: ESTree.Node | undefined, name: string): ESTree.Node | undefined => {
  return pipe(
    Option.fromNullishOr(options),
    Option.filter(isNodeOfType('ObjectExpression')),
    Option.flatMap((object) => {
      return propertyValue(object, name);
    }),
    Option.getOrUndefined,
  );
};

/**
 * Whether a handler, where there is one, recovers ({@link recovers}).
 */
const isRecovering = (references: References, handler: ESTree.Node | undefined): boolean => {
  return Option.exists(Option.fromNullishOr(handler), (present) => {
    return recovers(references, present);
  });
};

/**
 * The string an argument writes out, if it is a string literal.
 */
const stringOf = (node: ESTree.Node | undefined): Option.Option<string> => {
  return Option.flatMap(Option.fromNullishOr(node), staticString);
};

/**
 * Whether an argument is the string literal `value`.
 */
const isString = (node: ESTree.Node | undefined, value: string): boolean => {
  return Option.contains(stringOf(node), value);
};

/**
 * Whether a table of handlers is an object written out without a spread, so the tags it names are known.
 */
const isPlainTable = (node: ESTree.Node | undefined): boolean => {
  return pipe(
    Option.fromNullishOr(node),
    Option.filter(isNodeOfType('ObjectExpression')),
    Option.exists(({ properties }) => {
      return Array.every(properties, isNodeOfType('Property'));
    }),
  );
};

/**
 * Whether the arguments of a handler, after the effect, make it recover every `PlatformError`.
 */
type Judge = (references: References, args: readonly ESTree.Node[]) => boolean;

/**
 * The judges by the path of the function they judge.
 */
type Judges = {
  readonly [Name in string]: Judge;
};

/**
 * Whether a `catch` (or `catchEager`) recovers with its handler.
 */
const recoversInCatch: Judge = (references, [handler]) => {
  return isRecovering(references, handler);
};

/**
 * Whether a `match` (or `matchEager`) has a blind `onFailure`, which gives a value and cannot fail.
 */
const recoversInMatch: Judge = (references, [options]) => {
  return Option.exists(Option.fromNullishOr(valueNamed(options, 'onFailure')), (handler) => {
    return isBlind(references, handler);
  });
};

/**
 * Whether a `matchEffect` has a blind `onFailure` that does not fail again.
 */
const recoversInMatchEffect: Judge = (references, [options]) => {
  return Option.exists(Option.fromNullishOr(valueNamed(options, 'onFailure')), (handler) => {
    return recoversBlind(references, handler);
  });
};

/**
 * The handlers judged by their arguments, by the path of the function: a `catch` with a recovering
 * handler, a `match` with a blind `onFailure`, a `catchTag` or `catchTags` that recovers
 * `'PlatformError'` (or whose recovering `orElse`, the last argument, is handed it), and a
 * `catchReason` or `catchReasons` of `'PlatformError'` that recovers its `Unknown` reason or has a
 * recovering `orElse`, which is handed the reasons it does not name, permission failures included.
 */
const JUDGES = {
  'Effect.catch': recoversInCatch,
  'Effect.catchEager': recoversInCatch,
  'Effect.catchReason': (references, [tag, reason, handler, orElse]) => {
    if (!isString(tag, PLATFORM_ERROR_TAG)) {
      return false;
    }

    if (isRecovering(references, orElse)) {
      return true;
    }

    return isString(reason, UNKNOWN_REASON) && isRecovering(references, handler);
  },
  'Effect.catchReasons': (references, [tag, handlers, orElse]) => {
    if (!isString(tag, PLATFORM_ERROR_TAG)) {
      return false;
    }

    return isRecovering(references, valueNamed(handlers, UNKNOWN_REASON)) || isRecovering(references, orElse);
  },
  'Effect.catchTag': (references, [tag, handler, orElse]) => {
    if (isString(tag, PLATFORM_ERROR_TAG)) {
      return isRecovering(references, handler);
    }

    return Option.isSome(stringOf(tag)) && isRecovering(references, orElse);
  },
  'Effect.catchTags': (references, [handlers, orElse]) => {
    const platformError = valueNamed(handlers, PLATFORM_ERROR_TAG);

    if (Predicate.isNotUndefined(platformError)) {
      return isRecovering(references, platformError);
    }

    return isPlainTable(handlers) && isRecovering(references, orElse);
  },
  'Effect.match': recoversInMatch,
  'Effect.matchEager': recoversInMatch,
  'Effect.matchEffect': recoversInMatchEffect,
} as const satisfies Judges;

/**
 * Whether a handler named `callee`, with the arguments after the effect, recovers every `PlatformError`. An argument
 * that names a `const` or a function of the file is judged as what it names.
 */
const recoversWhole = (references: References, callee: ESTree.Node, args: readonly ESTree.Node[]): boolean => {
  if (isReferenceTo(references, callee, ALWAYS_SWALLOWING)) {
    return true;
  }

  const written = Array.map(args, (argument) => {
    return writtenValue(references.sourceCode, argument);
  });

  return pipe(
    Record.toEntries(JUDGES),
    Array.findFirst(([name]) => {
      return isReferenceTo(references, callee, [name]);
    }),
    Option.exists(([, judge]) => {
      return judge(references, written);
    }),
  );
};

/**
 * Whether a step of a `pipe` swallows: a bare handler (`Effect.option`), or a call of one, also held by a `const`.
 */
const isSwallowingStep = (references: References, node: ESTree.Node): boolean => {
  const step = writtenValue(references.sourceCode, node);

  if (step.type !== 'CallExpression') {
    return recoversWhole(references, step, []);
  }

  return recoversWhole(references, step.callee, step.arguments);
};

/**
 * The method of the file system call a call swallows the failure of: as the first step of its `pipe`, or data-first.
 */
export const swallowedFileSystemCall = (references: References, call: ESTree.CallExpression): Option.Option<ESTree.MemberExpression> => {
  const piped = Option.flatMap(pipeCall(references, call), ({ steps, value }) => {
    return Option.filter(fileSystemCallee(value), () => {
      return Option.exists(Array.head(steps), (step) => {
        return isSwallowingStep(references, step);
      });
    });
  });

  return Option.orElse(piped, () => {
    return pipe(
      Array.head(call.arguments),
      Option.flatMap(fileSystemCallee),
      Option.filter(() => {
        return recoversWhole(references, call.callee, Array.drop(call.arguments, 1));
      }),
    );
  });
};

/**
 * The parent of a node, none for the program.
 */
const parentOf = (node: ESTree.Node): Option.Option<ESTree.Node> => {
  return Option.fromNullishOr(node.parent);
};

/**
 * The call a handler function is an argument of, directly or as a
 * property of the table a `match` takes (`{ onFailure: () => false }`).
 */
const handedTo = (handler: ESTree.Node): Option.Option<ESTree.CallExpression> => {
  return pipe(
    parentOf(handler),
    Option.flatMap((parent) => {
      if (parent.type !== 'Property') {
        return Option.some(parent);
      }

      return pipe(parentOf(parent), Option.filter(isNodeOfType('ObjectExpression')), Option.flatMap(parentOf));
    }),
    Option.filter(isNodeOfType('CallExpression')),
  );
};

/**
 * Whether a function is the handler that `no-swallowed-file-system-error` reports: an argument of a call that swallows
 * the failure of a file system call, either data-first or as the first step of the `pipe` of that call. Other rules'
 * fixes leave such a handler alone, since the report stays whatever they write.
 */
export const isSwallowingHandler = (references: References, handler: ESTree.Node): boolean => {
  return Option.exists(handedTo(handler), (call) => {
    if (Option.isSome(swallowedFileSystemCall(references, call))) {
      return true;
    }

    return pipe(
      parentOf(call),
      Option.filter(isNodeOfType('CallExpression')),
      Option.exists((piped) => {
        if (Option.isNone(swallowedFileSystemCall(references, piped))) {
          return false;
        }

        return Option.exists(pipeCall(references, piped), ({ steps }) => {
          return Option.contains(Array.head(steps), call);
        });
      }),
    );
  });
};
