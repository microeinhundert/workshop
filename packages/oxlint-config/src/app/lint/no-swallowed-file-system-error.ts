import { Array, Function, Match, Option, pipe, Record } from 'effect';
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
 * The expression an inline handler returns: its expression body, or the argument of the first `return` of its block.
 */
const returnedBy = (handler: ESTree.ArrowFunctionExpression | ESTree.Function): Option.Option<ESTree.Node> => {
  if (handler.body?.type !== 'BlockStatement') {
    return Option.fromNullishOr(handler.body);
  }

  return pipe(
    Array.findFirst(handler.body.body, isNodeOfType('ReturnStatement')),
    Option.flatMapNullishOr(({ argument }) => {
      return argument;
    }),
  );
};

/**
 * Whether a handler is an inline function that recovers: it does not return `Effect.fail(…)` or `Effect.die(…)` (and,
 * for `blind`, takes no parameter). Anything else (a name, a call that builds the handler, a generator) is not judged.
 */
const recovers = (references: References, handler: ESTree.Node | undefined, blind = false): boolean => {
  return pipe(
    Option.fromNullishOr(handler),
    Option.map(unwrapSyntax),
    Option.filter(isInlineFunction),
    Option.exists((inline) => {
      const refails = Option.exists(returnedBy(inline), (returned) => {
        const call = unwrapSyntax(returned);

        return call.type === 'CallExpression' && isReferenceTo(references, call.callee, ['Effect.fail', 'Effect.die']);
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
 * Whether an argument is the string literal `value`.
 */
const isString = (node: ESTree.Node | undefined, value: string): boolean => {
  return Option.exists(Option.fromNullishOr(node), (argument) => {
    return Option.contains(staticString(unwrapSyntax(argument)), value);
  });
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
 * The handlers judged by their arguments, by the path of the function: a `catch`, `catchTag` or `catchTags` of
 * `'PlatformError'` with a recovering inline handler, a `match` with a blind `onFailure`, and the `Unknown` reason of
 * `catchReason` or `catchReasons`.
 */
const JUDGES = {
  'Effect.catch': (references, [handler]) => {
    return recovers(references, handler);
  },
  'Effect.catchReason': (references, [tag, reason, handler]) => {
    if (!isString(tag, PLATFORM_ERROR_TAG) || !isString(reason, UNKNOWN_REASON)) {
      return false;
    }

    return recovers(references, handler);
  },
  'Effect.catchReasons': (references, [tag, handlers]) => {
    return isString(tag, PLATFORM_ERROR_TAG) && recovers(references, valueNamed(handlers, UNKNOWN_REASON));
  },
  'Effect.catchTag': (references, [tag, handler]) => {
    return isString(tag, PLATFORM_ERROR_TAG) && recovers(references, handler);
  },
  'Effect.catchTags': (references, [handlers]) => {
    return recovers(references, valueNamed(handlers, PLATFORM_ERROR_TAG));
  },
  'Effect.match': (references, [options]) => {
    return isBlind(references, valueNamed(options, 'onFailure'));
  },
  'Effect.matchEffect': (references, [options]) => {
    return isBlind(references, valueNamed(options, 'onFailure'));
  },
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
 * - `Effect.catch` with an inline function that does not return `Effect.fail(…)` or `Effect.die(…)`.
 * - `Effect.match` and `Effect.matchEffect` whose `onFailure` is an inline function without a parameter or a constant function
 *   (`Function.constFalse`, `Function.constant(…)`).
 * - `Effect.catchTag('PlatformError', …)` and `Effect.catchTags({ PlatformError: … })` with such an inline handler.
 * - `Effect.catchReason('PlatformError', 'Unknown', …)` and `Effect.catchReasons('PlatformError', { Unknown: … })` with such a handler.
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
        "This recovers every `PlatformError` of the file system call (a permission failure, a broken link) where usually only a missing file was meant. Recover the reason that is meant with `Effect.catchReason('PlatformError', 'NotFound', …)`, or map the failure to a typed one with `Effect.mapError`.",
    },
    type: 'problem',
  },
});
