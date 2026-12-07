import { Array, Function, Match, Option, pipe, Predicate, Record } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { pipeCall } from '../../shared/lib/pipe-calls.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { staticKeyName, staticString } from '../../shared/lib/static-name.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The handlers that turn every failure into a value without looking at it.
 */
const ALWAYS_SWALLOWING = ['Effect.ignore', 'Effect.ignoreCause', 'Effect.option', 'Effect.orElseSucceed'];

/**
 * The functions that return a constant whatever they are given.
 */
const CONSTANT_FUNCTIONS = ['Function.constFalse', 'Function.constNull', 'Function.constTrue', 'Function.constUndefined', 'Function.constVoid', 'Function.constant'];

/**
 * The constructors of an effect that fails, which a handler returns to fail again.
 */
const FAILING_CONSTRUCTORS = ['Effect.die', 'Effect.fail', 'Effect.failCause', 'Effect.failCauseSync', 'Effect.failSync'];

/**
 * The tag of the error every `FileSystem` failure is.
 */
const PLATFORM_ERROR_TAG = 'PlatformError';

/**
 * The reason of a `PlatformError` that stands for every errno the file system adapter does not map.
 */
const UNKNOWN_REASON = 'Unknown';

/**
 * Whether a node names the `fileSystem` service: `fileSystem`, or a member `<owner>.fileSystem`.
 */
const isFileSystemService = (node: ESTree.Node): boolean => {
  return Match.value(unwrapSyntax(node)).pipe(
    Match.discriminator('type')('Identifier', ({ name }) => {
      return name === 'fileSystem';
    }),
    Match.discriminator('type')('MemberExpression', (member) => {
      return isMemberNamed(member, 'fileSystem');
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a node is a call of a method of the `fileSystem` service (`fileSystem.readDirectory(folder)`) other than
 * `exists`, which maps `NotFound` to `false` itself.
 */
const isFileSystemCall = (node: ESTree.Node): boolean => {
  const call = unwrapSyntax(node);

  if (call.type !== 'CallExpression' || call.callee.type !== 'MemberExpression') {
    return false;
  }

  return !isMemberNamed(call.callee, 'exists') && isFileSystemService(call.callee.object);
};

/**
 * The value an options object holds under a key.
 */
const valueNamed = (options: ESTree.Node | undefined, name: string): ESTree.Node | undefined => {
  return pipe(
    Option.fromNullishOr(options),
    Option.map(unwrapSyntax),
    Option.filter(isNodeOfType('ObjectExpression')),
    Option.flatMap((object) => {
      return Array.findFirst(object.properties, (property) => {
        return property.type === 'Property' && Option.contains(staticKeyName(property), name);
      });
    }),
    Option.filter(isNodeOfType('Property')),
    Option.map((property) => {
      return property.value;
    }),
    Option.getOrUndefined,
  );
};

/**
 * Whether a node is a function literal.
 */
const isInlineFunction = (node: ESTree.Node): node is ESTree.ArrowFunctionExpression | ESTree.Function => {
  return node.type === 'ArrowFunctionExpression' || node.type === 'FunctionExpression';
};

/**
 * The expressions a statement returns: those of its `return`, and of the `return`s in the blocks and `if` branches it
 * holds. A `return` inside a loop, a `switch`, a `try` or a nested function is not followed.
 */
const returnedFrom = (statement: ESTree.Node): readonly ESTree.Node[] => {
  return Match.value(statement).pipe(
    Match.discriminator('type')('ReturnStatement', ({ argument }) => {
      return Array.fromNullishOr(argument);
    }),
    Match.discriminator('type')('BlockStatement', ({ body }) => {
      return Array.flatMap(body, returnedFrom);
    }),
    Match.discriminator('type')('IfStatement', ({ alternate, consequent }) => {
      return Array.flatMap([consequent, ...Array.fromNullishOr(alternate)], returnedFrom);
    }),
    Match.orElse(Array.empty<ESTree.Node>),
  );
};

/**
 * The expressions an inline handler returns: its expression body, or every `return` of its block (`returnedFrom`).
 */
const returnedBy = (handler: ESTree.ArrowFunctionExpression | ESTree.Function): readonly ESTree.Node[] => {
  if (handler.body?.type !== 'BlockStatement') {
    return Array.fromNullishOr(handler.body);
  }

  return returnedFrom(handler.body);
};

/**
 * Whether a returned expression may fail again: a call of a failing constructor (`Effect.fail`, `Effect.failSync`,
 * `Effect.failCause`, `Effect.die`, …), or a conditional or logical expression one of whose branches is one, as
 * `(error) => isMissing(error) ? Effect.succeed(fallback) : Effect.fail(error)` recovers only some reasons.
 */
const mayFailAgain = (references: References, returned: ESTree.Node): boolean => {
  return Match.value(unwrapSyntax(returned)).pipe(
    Match.discriminator('type')('CallExpression', ({ callee }) => {
      return isReferenceTo(references, callee, FAILING_CONSTRUCTORS);
    }),
    Match.discriminator('type')('ConditionalExpression', ({ alternate, consequent }) => {
      return mayFailAgain(references, consequent) || mayFailAgain(references, alternate);
    }),
    Match.discriminator('type')('LogicalExpression', ({ left, right }) => {
      return mayFailAgain(references, left) || mayFailAgain(references, right);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a handler is an inline function that recovers: what it returns cannot fail again (`mayFailAgain`) and, for
 * `blind`, it takes no parameter. Anything else (a name, a call that builds the handler, a generator) is not judged.
 */
const recovers = (references: References, handler: ESTree.Node | undefined, blind = false): boolean => {
  return pipe(
    Option.fromNullishOr(handler),
    Option.map(unwrapSyntax),
    Option.filter(isInlineFunction),
    Option.exists((inline) => {
      const refails = Array.some(returnedBy(inline), (returned) => {
        return mayFailAgain(references, returned);
      });

      if (inline.generator || refails) {
        return false;
      }

      return !blind || inline.params.length === 0;
    }),
  );
};

/**
 * Whether the `onFailure` handler of a `match` never looks at the error: a recovering function without a parameter, or a
 * constant function (`Function.constFalse`, `Function.constant(…)`).
 */
const isBlind = (references: References, handler: ESTree.Node | undefined): boolean => {
  if (recovers(references, handler, true)) {
    return true;
  }

  return pipe(
    Option.fromNullishOr(handler),
    Option.map(unwrapSyntax),
    Option.map((constant) => {
      return Match.value(constant).pipe(
        Match.discriminator('type')('CallExpression', ({ callee }) => {
          return callee;
        }),
        Match.orElse((other) => {
          return other;
        }),
      );
    }),
    Option.exists((constant) => {
      return isReferenceTo(references, constant, CONSTANT_FUNCTIONS);
    }),
  );
};

/**
 * The string an argument writes out, if it is a string literal.
 */
const stringOf = (node: ESTree.Node | undefined): Option.Option<string> => {
  return Option.flatMap(Option.fromNullishOr(node), (argument) => {
    return staticString(unwrapSyntax(argument));
  });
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
    Option.map(unwrapSyntax),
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
const judgeCatch: Judge = (references, [handler]) => {
  return recovers(references, handler);
};

/**
 * Whether a `match` (or `matchEffect`, `matchEager`) has a blind `onFailure`.
 */
const judgeMatch: Judge = (references, [options]) => {
  return isBlind(references, valueNamed(options, 'onFailure'));
};

/**
 * The handlers judged by their arguments, by the path of the function: a `catch` with a recovering inline handler, a
 * `match` with a blind `onFailure`, a `catchTag` or `catchTags` that recovers `'PlatformError'` (or whose recovering
 * `orElse`, the last argument, is handed it), and a `catchReason` or `catchReasons` of `'PlatformError'` that recovers
 * its `Unknown` reason or has a recovering `orElse`, which is handed the reasons it does not name, permission failures
 * included.
 */
const JUDGES = {
  'Effect.catch': judgeCatch,
  'Effect.catchEager': judgeCatch,
  'Effect.catchReason': (references, [tag, reason, handler, orElse]) => {
    if (!isString(tag, PLATFORM_ERROR_TAG)) {
      return false;
    }

    if (recovers(references, orElse)) {
      return true;
    }

    return isString(reason, UNKNOWN_REASON) && recovers(references, handler);
  },
  'Effect.catchReasons': (references, [tag, handlers, orElse]) => {
    if (!isString(tag, PLATFORM_ERROR_TAG)) {
      return false;
    }

    return recovers(references, valueNamed(handlers, UNKNOWN_REASON)) || recovers(references, orElse);
  },
  'Effect.catchTag': (references, [tag, handler, orElse]) => {
    if (isString(tag, PLATFORM_ERROR_TAG)) {
      return recovers(references, handler);
    }

    return Option.isSome(stringOf(tag)) && recovers(references, orElse);
  },
  'Effect.catchTags': (references, [handlers, orElse]) => {
    const platformError = valueNamed(handlers, PLATFORM_ERROR_TAG);

    if (Predicate.isNotUndefined(platformError)) {
      return recovers(references, platformError);
    }

    return isPlainTable(handlers) && recovers(references, orElse);
  },
  'Effect.match': judgeMatch,
  'Effect.matchEager': judgeMatch,
  'Effect.matchEffect': judgeMatch,
} as const satisfies Judges;

/**
 * Whether a handler named `callee`, with the arguments after the effect, recovers every `PlatformError`.
 */
const recoversWhole = (references: References, callee: ESTree.Node, args: readonly ESTree.Node[]): boolean => {
  if (isReferenceTo(references, callee, ALWAYS_SWALLOWING)) {
    return true;
  }

  return pipe(
    Record.toEntries(JUDGES),
    Array.findFirst(([name]) => {
      return isReferenceTo(references, callee, [name]);
    }),
    Option.exists(([, judge]) => {
      return judge(references, args);
    }),
  );
};

/**
 * Whether a step of a `pipe` swallows: a bare handler (`Effect.option`), or a call of one.
 */
const swallowingStep = (references: References, node: ESTree.Node): boolean => {
  const step = unwrapSyntax(node);

  if (step.type !== 'CallExpression') {
    return recoversWhole(references, step, []);
  }

  return recoversWhole(references, step.callee, step.arguments);
};

/**
 * Whether a call swallows the failure of a file system call applied to it directly: the first step of a `pipe` of the
 * call, or a handler called data-first on it.
 */
const swallowsFileSystemError = (references: References, call: ESTree.CallExpression): boolean => {
  const piped = Option.exists(pipeCall(references, call), ({ steps, value }) => {
    if (!isFileSystemCall(value)) {
      return false;
    }

    return Option.exists(Array.head(steps), (step) => {
      return swallowingStep(references, step);
    });
  });

  if (piped) {
    return true;
  }

  if (!Option.exists(Array.head(call.arguments), isFileSystemCall)) {
    return false;
  }

  return recoversWhole(references, call.callee, Array.drop(call.arguments, 1));
};

/**
 * Bans swallowing the `PlatformError` of a `FileSystem` call whole, where usually only a missing file was meant.
 *
 * Reported where the recovery is the first step of a `pipe` of the call (also `yield*` of one in `Effect.gen`), or is
 * called data-first on it:
 * - `Effect.orElseSucceed`, `Effect.option`, `Effect.ignore`, `Effect.ignoreCause`.
 * - `Effect.catch` (`catchEager`) with an inline function none of whose returned branches fails again (`Effect.fail`,
 *   `failSync`, `failCause`, `failCauseSync`, `die`).
 * - `Effect.match`, `matchEffect` and `matchEager` whose `onFailure` is an inline function without a parameter or a constant function
 *   (`Function.constFalse`, `Function.constant(…)`).
 * - `Effect.catchTag('PlatformError', …)` and `Effect.catchTags({ PlatformError: … })` with such an inline handler.
 * - `Effect.catchReason('PlatformError', 'Unknown', …)` and `Effect.catchReasons('PlatformError', { Unknown: … })` with such a handler.
 * - A recovering `orElse` (the last argument) of those four that is handed a `PlatformError` or some of its reasons.
 *
 * Not judged: a handler that is not an inline function (a name, `failedWith(…)`), a call of the service's `exists`, a
 * recovery behind another step, a function of the module that reaches the file system, `Effect.exit` and `Effect.result`.
 *
 * Recover the reasons that are meant instead, `Effect.catchReason('PlatformError', 'NotFound', …)`
 * (`Effect.catchReasons` for several), or map the failure to a typed one (`Effect.mapError`).
 */
export const noSwallowedFileSystemError = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        if (!swallowsFileSystemError(references, node)) {
          return;
        }

        context.report({
          messageId: 'swallowedFileSystemError',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow swallowing the PlatformError of a FileSystem call into a default.',
    },
    messages: {
      swallowedFileSystemError:
        "This recovers every `PlatformError` of the file system call (a permission failure, a broken link), or with the `Unknown` reason every errno the adapter does not map (`EIO`, `ENOSPC`), where usually only a missing file was meant. Recover the reason that is meant with `Effect.catchReason('PlatformError', 'NotFound', …)`, or map the failure to a typed one with `Effect.mapError`.",
    },
    type: 'problem',
  },
});
