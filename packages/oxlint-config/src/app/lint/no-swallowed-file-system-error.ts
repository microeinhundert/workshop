import { Array, Boolean, Function, Match, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isMemberNamed, memberName } from '../../shared/lib/member-name.ts';
import { pipeCall } from '../../shared/lib/pipe-calls.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { isStringLiteral } from '../../shared/lib/tagged-values.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The handlers that turn every failure into a value without looking at it: `orElseSucceed`, `orElse`, the untagged
 * `catch` and `option`.
 */
const SWALLOWING_HANDLERS = ['Effect.catch', 'Effect.option', 'Effect.orElse', 'Effect.orElseSucceed'];

/**
 * The steps that keep the failure of the effect they are applied to, so a handler after them still sees the file
 * system's `PlatformError`.
 */
const FAILURE_KEEPING_STEPS = ['Effect.andThen', 'Effect.as', 'Effect.asVoid', 'Effect.flatMap', 'Effect.map', 'Effect.tap'];

/**
 * The tag of the error every `FileSystem` failure is: `catchTag` of it recovers every reason.
 */
const PLATFORM_ERROR_TAG = 'PlatformError';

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
 * Whether an expression names the file system service: `fileSystem` or a member `<owner>.fileSystem`.
 */
const isFileSystem = (node: ESTree.Node): boolean => {
  return Match.value(unwrapSyntax(node)).pipe(
    Match.discriminator('type')('Identifier', ({ name }) => {
      return name === FILE_SYSTEM_NAME;
    }),
    Match.discriminator('type')('MemberExpression', (member) => {
      return Option.contains(memberName(member), FILE_SYSTEM_NAME);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a node is a call of a method of the file system service (`fileSystem.readDirectory(folder)`).
 */
const isFileSystemCall = (node: ESTree.Node): boolean => {
  const call = unwrapSyntax(node);

  if (call.type !== 'CallExpression') {
    return false;
  }

  if (call.callee.type !== 'MemberExpression') {
    return false;
  }

  return isFileSystem(call.callee.object) && !isMemberNamed(call.callee, ANSWERING_METHOD);
};

/**
 * Whether an argument is the string literal `'PlatformError'`.
 */
const isPlatformErrorTag = (node: ESTree.Node): boolean => {
  return isStringLiteral(node) && node.value === PLATFORM_ERROR_TAG;
};

/**
 * The constructors of an effect that fails: a handler that returns one maps the failure instead of recovering it.
 */
const FAILING_CONSTRUCTORS = ['Effect.die', 'Effect.fail', 'Effect.failSync'];

/**
 * The expression a handler function returns: its expression body, or the argument of the first `return` of its block.
 */
const returnedExpression = (handler: ESTree.Node): Option.Option<ESTree.Node> => {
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
 * Whether a handler returns a failure (`Effect.fail(…)`), so it maps the error rather than recovering from it.
 */
const handlerFails = (references: References, handler: ESTree.Node): boolean => {
  return Option.exists(returnedExpression(handler), (returned) => {
    const call = unwrapSyntax(returned);

    return call.type === 'CallExpression' && isReferenceTo(references, call.callee, FAILING_CONSTRUCTORS);
  });
};

/**
 * Whether a step is `Effect.catchTag('PlatformError', …)`, which recovers every reason of every file system failure.
 */
const isPlatformErrorCatch = (references: References, step: ESTree.Node): boolean => {
  if (step.type !== 'CallExpression' || !isReferenceTo(references, step.callee, ['Effect.catchTag'])) {
    return false;
  }

  const recovers = Option.exists(Array.get(step.arguments, 1), (handler) => {
    return !handlerFails(references, handler);
  });

  return recovers && Option.exists(Array.head(step.arguments), isPlatformErrorTag);
};

/**
 * Whether a call is `Effect.catchTag(fileSystem.…(…), 'PlatformError', …)`, data-first.
 */
const catchesDataFirst = (references: References, call: ESTree.CallExpression): boolean => {
  if (!isReferenceTo(references, call.callee, ['Effect.catchTag'])) {
    return false;
  }

  return Option.exists(Array.head(call.arguments), isFileSystemCall) && Option.exists(Array.get(call.arguments, 1), isPlatformErrorTag);
};

/**
 * Whether a step is a swallowing handler, called or passed as it is.
 */
const isSwallowingStep = (references: References, node: ESTree.Node): boolean => {
  const step = unwrapSyntax(node);

  if (isReferenceTo(references, step, SWALLOWING_HANDLERS) || isPlatformErrorCatch(references, step)) {
    return true;
  }

  return step.type === 'CallExpression' && isReferenceTo(references, step.callee, SWALLOWING_HANDLERS);
};

/**
 * Whether a step keeps the failure of the effect it is applied to (`Effect.map(…)`, `Effect.tap(…)`).
 */
const isFailureKeepingStep = (references: References, node: ESTree.Node): boolean => {
  const step = unwrapSyntax(node);

  return step.type === 'CallExpression' && isReferenceTo(references, step.callee, FAILURE_KEEPING_STEPS);
};

/**
 * Whether a call swallows the failure of a file system call: a `pipe` of the call whose first step is a swallowing
 * handler, or such a handler called data-first on it.
 */
const swallowsFileSystemError = (references: References, call: ESTree.CallExpression): boolean => {
  const piped = Option.exists(pipeCall(references, call), ({ steps, value }) => {
    if (!isFileSystemCall(value)) {
      return false;
    }

    return pipe(
      steps,
      Array.dropWhile((step) => {
        return isFailureKeepingStep(references, step);
      }),
      Array.head,
      Option.exists((first) => {
        return isSwallowingStep(references, first);
      }),
    );
  });

  const dataFirst = pipe(
    Array.head(call.arguments),
    Option.exists((first) => {
      return isReferenceTo(references, call.callee, SWALLOWING_HANDLERS) && isFileSystemCall(first);
    }),
  );

  return Boolean.some([piped, dataFirst, catchesDataFirst(references, call)]);
};

/**
 * Bans swallowing the `PlatformError` of a `FileSystem` call whole: `fileSystem.readDirectory(folder)` piped straight
 * into `Effect.orElseSucceed`, `Effect.orElse`, `Effect.option`, an untagged `Effect.catch` or
 * `Effect.catchTag('PlatformError', …)`, also after steps that keep the failure (`Effect.map`, `Effect.tap`, `Effect.as`).
 * Such a handler recovers every reason (a permission failure, a broken link) where usually only a missing file was meant. Recover the reasons that are meant,
 * `Effect.catchReason('PlatformError', 'NotFound', …)` (`Effect.catchReasons` for several), or map the failure to a typed one (`Effect.mapError`).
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
