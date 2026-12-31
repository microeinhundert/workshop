import { Array, Match, Option, pipe, type Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { stableConstInitializer } from '../../shared/lib/const-initializers.ts';
import { memberName } from '../../shared/lib/member-name.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { resolveVariable } from '../../shared/lib/scope.ts';
import { isInTestsFolder } from '../../shared/lib/tests-folder.ts';
import { unwrapTypedExpression } from '../../shared/lib/typed-wrappers.ts';

/**
 * The service that spawns child processes.
 */
const SERVICE = ['ChildProcessSpawner.ChildProcessSpawner'];

/**
 * The constructor of a spawner, whose argument is the implementation of `spawn`, which may call another spawner's.
 */
const SPAWNER_MAKE = ['ChildProcessSpawner.make'];

/**
 * The constructor of a command, which `yield*` spawns.
 */
const COMMAND_MAKE = ['ChildProcess.make'];

/**
 * The helpers of the service a test may not run a process through: `string` and `lines` return the standard output
 * alone, so a failing command shows only a missing substring, without its standard error or exit code.
 */
const HELPERS_HIDING_FAILURES = ['lines', 'string'];

/**
 * Whether an expression is what a predicate accepts, or a `const` bound to it.
 */
const isOrAliases = (references: References, node: ESTree.Node, isBase: Predicate.Predicate<ESTree.Node>): boolean => {
  const written = unwrapTypedExpression(node);

  if (isBase(written)) {
    return true;
  }

  return pipe(
    Option.liftPredicate(written, isNodeOfType('Identifier')),
    Option.flatMap((identifier) => {
      return resolveVariable(references.sourceCode, identifier);
    }),
    Option.flatMap(stableConstInitializer),
    Option.exists((initializer) => {
      return isOrAliases(references, initializer, isBase);
    }),
  );
};

/**
 * Whether an expression is the service, `yield*` of it, or a `const` bound to either.
 */
const isSpawner = (references: References, node: ESTree.Node): boolean => {
  return isOrAliases(references, node, (written) => {
    if (isReferenceTo(references, written, SERVICE)) {
      return true;
    }

    return (
      isNodeOfType('YieldExpression')(written) &&
      Option.exists(Option.fromNullishOr(written.argument), (yielded) => {
        return isReferenceTo(references, yielded, SERVICE);
      })
    );
  });
};

/**
 * Whether an expression is a call of `ChildProcess.make`.
 */
const isMakeCall = (references: References, node: ESTree.Node): node is ESTree.CallExpression => {
  return isNodeOfType('CallExpression')(node) && isReferenceTo(references, node.callee, COMMAND_MAKE);
};

/**
 * Whether an expression is a command: a `ChildProcess.make(…)` call, a template tagged `ChildProcess.make` or
 * `ChildProcess.make({ … })`, or a `const` bound to one.
 */
const isCommand = (references: References, node: ESTree.Node): boolean => {
  return isOrAliases(references, node, (written) => {
    if (isNodeOfType('TaggedTemplateExpression')(written)) {
      return isReferenceTo(references, written.tag, COMMAND_MAKE) || isMakeCall(references, written.tag);
    }

    return isMakeCall(references, written);
  });
};

/**
 * Whether a node is inside the implementation of a spawner, the argument of `ChildProcessSpawner.make(…)`, which
 * delegates to another spawner's `spawn` as the stand-ins of the tests do.
 */
const isInsideSpawnerMake = (references: References, node: ESTree.Node): boolean => {
  return Option.exists(Option.fromNullishOr(node.parent), (parent) => {
    if (parent.type === 'CallExpression' && isReferenceTo(references, parent.callee, SPAWNER_MAKE)) {
      return true;
    }

    return isInsideSpawnerMake(references, parent);
  });
};

/**
 * The message for a member of the service read by name: `rawSpawn` for `spawn`, `untypedSignal` for `exitCode`, and in
 * a test `helperInTests` for a helper that hides the standard error and the exit code; none for any other member.
 */
const bannedMemberMessage = (inTests: boolean, member: ESTree.MemberExpression): Option.Option<string> => {
  return Option.flatMap(memberName(member), (name) => {
    return Match.value(name).pipe(
      Match.withReturnType<Option.Option<string>>(),
      Match.when('spawn', () => {
        return Option.some('rawSpawn');
      }),
      Match.when('exitCode', () => {
        return Option.some('untypedSignal');
      }),
      Match.orElse((helper) => {
        return Option.liftPredicate('helperInTests', () => {
          return inTests && Array.contains(HELPERS_HIDING_FAILURES, helper);
        });
      }),
    );
  });
};

/**
 * Whether a node is `yield*` of a command, which spawns it.
 */
const isYieldedCommand = (references: References, node: ESTree.YieldExpression): boolean => {
  return (
    node.delegate &&
    Option.exists(Option.fromNullishOr(node.argument), (yielded) => {
      return isCommand(references, yielded);
    })
  );
};

/**
 * Bans `spawn` of the `ChildProcessSpawner` service outside the module of the shared process primitive: its handle
 * leaves every piped output nobody reads to fill its pipe, which blocks the child, and whether a handle is drained is a
 * property of how data flows through the code, which no lint rule can prove. Spawn through the primitive, which owns
 * the handle and reads every output to its end, or through the helpers of the service (`string`, `lines`,
 * `streamString`, `streamLines`), which drain what they do not return. The helper `exitCode` is reported as well: it
 * fails with a raw `PlatformError` when a signal ends the process, where the primitive's `runProcess` fails with the
 * typed `ProcessSignalled`. The rule sees the member read from the service,
 * from what is yielded from it or from a `const` bound to either, called or taken as a value, and `yield*` of a
 * `ChildProcess.make(…)` command (or a template tagged `ChildProcess.make`), written in place or bound to a `const`,
 * which spawns it. The implementation of a spawner (`ChildProcessSpawner.make(…)`), which delegates to another's
 * `spawn`, is allowed, as are the primitives' own modules (`run-process.ts` and `stream-process-lines.ts`, exempt in
 * `packages/effect-kit/vite.config.ts`) and the CLI test of this package (`vite.config.ts` of
 * `@microeinhundert/oxlint-config`), which cannot depend on it. In a module of a `tests/` folder the helpers `string`
 * and `lines` are reported too: they return the standard output alone, so a command that fails shows only a missing
 * substring; a test runs its process through `runProcess`, whose failure carries the exit code and both outputs.
 */
export const noRawChildProcessSpawn = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect', 'effect/process');
    const inTests = isInTestsFolder(context.filename);

    return {
      MemberExpression: (node) => {
        const messageId = bannedMemberMessage(inTests, node);

        if (Option.isSome(messageId) && isSpawner(references, node.object) && !isInsideSpawnerMake(references, node)) {
          context.report({
            messageId: messageId.value,
            node,
          });
        }
      },
      YieldExpression: (node) => {
        if (isYieldedCommand(references, node) && !isInsideSpawnerMake(references, node)) {
          context.report({
            messageId: 'rawSpawn',
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: "Require child processes to be spawned through the shared process primitive or the ChildProcessSpawner service's draining helpers, not its raw spawn.",
    },
    messages: {
      helperInTests:
        'In a test, `string` and `lines` drop the standard error and the exit code, so a command that fails shows only a missing substring. Run it through `runProcess` from `@microeinhundert/effect-kit`, whose result and failure carry the exit code and both outputs, and assert on those.',
      rawSpawn:
        "A raw `spawn` (also `yield*` of a command, which spawns it) returns a handle whose piped output nobody has to read, and a child that fills a pipe blocks. Run the process through `runProcess` from `@microeinhundert/effect-kit`, which reads stdout and stderr to their end, or through the service's helpers: `string`, `lines`, `streamString` or `streamLines`, which drain what they do not return (stderr until stdout ends, unless `includeStderr`).",
      untypedSignal:
        'The service’s `exitCode` fails with an untyped `PlatformError` when a signal ends the process, so a crashed command reads as one that could not be run. Run it through `runProcess` from `@microeinhundert/effect-kit`, whose result carries the exit code and which fails with `ProcessSignalled` then; its command may pass `stdout` and `stderr` through (`inherit`).',
    },
    type: 'problem',
  },
});
