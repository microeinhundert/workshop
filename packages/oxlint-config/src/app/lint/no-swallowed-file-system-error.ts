import { Array, Function, Match, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isMemberNamed, memberName } from '../../shared/lib/member-name.ts';
import { pipeCall } from '../../shared/lib/pipe-calls.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The handlers that turn every failure into a value without looking at it: `orElseSucceed`, `orElse` and the untagged
 * `catch`.
 */
const SWALLOWING_HANDLERS = ['Effect.catch', 'Effect.orElse', 'Effect.orElseSucceed'];

/**
 * The name the `FileSystem` service is bound to, as the house rule `house/service-binding-name` writes it.
 */
const FILE_SYSTEM_NAME = 'fileSystem';

/**
 * The method that answers whether a path exists: a missing file is its `false`, not a failure, so a handler that turns
 * its remaining failures (an unreadable path) into `false` hides no `NotFound` and is left alone.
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
 * Whether a step is a swallowing handler, called or passed as it is.
 */
const isSwallowingStep = (references: References, node: ESTree.Node): boolean => {
  const step = unwrapSyntax(node);

  if (isReferenceTo(references, step, SWALLOWING_HANDLERS)) {
    return true;
  }

  return step.type === 'CallExpression' && isReferenceTo(references, step.callee, SWALLOWING_HANDLERS);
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

    return Option.exists(Array.head(steps), (first) => {
      return isSwallowingStep(references, first);
    });
  });

  const dataFirst = pipe(
    Array.head(call.arguments),
    Option.exists((first) => {
      return isReferenceTo(references, call.callee, SWALLOWING_HANDLERS) && isFileSystemCall(first);
    }),
  );

  return piped || dataFirst;
};

/**
 * Bans swallowing the `PlatformError` of a `FileSystem` call whole: `fileSystem.readDirectory(folder)` piped straight
 * into `Effect.orElseSucceed`, `Effect.orElse` or an untagged `Effect.catch`. Such a handler recovers every reason (a
 * permission failure, a broken link) where usually only a missing file was meant. Recover the reason that is meant,
 * `Effect.catchReason('PlatformError', 'NotFound', …)`, or map the failure to a typed one (`Effect.mapError`).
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
