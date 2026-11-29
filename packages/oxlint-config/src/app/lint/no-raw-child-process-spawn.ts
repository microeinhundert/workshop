import { Array, Function, Match, Option, pipe, Predicate, String } from 'effect';
import { type Context, defineRule, type ESTree, type Variable } from 'vite-plus/lint/plugins';

import type { MakeScope } from '../../shared/lib/child-process-options.ts';
import { isCommandRunAsEffect } from '../../shared/lib/command-effects.ts';
import { stableConstInitializer } from '../../shared/lib/local-definitions.ts';
import { memberName } from '../../shared/lib/member-name.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { resolveVariable } from '../../shared/lib/scope.ts';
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
 * How many `const` aliases a spawner is followed through.
 */
const ALIAS_LIMIT = 3;

/**
 * Whether an expression yields the service: `yield* ChildProcessSpawner.ChildProcessSpawner`.
 */
const yieldsService = (references: References, node: ESTree.Node): boolean => {
  return Match.value(unwrapTypedExpression(node)).pipe(
    Match.discriminator('type')('YieldExpression', ({ argument }) => {
      return Option.exists(Option.fromNullishOr(argument), (yielded) => {
        return isReferenceTo(references, yielded, SERVICE);
      });
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a binding is declared with a type that names the service, as the parameter of a helper does:
 * `(spawner: (typeof ChildProcessSpawner.ChildProcessSpawner)['Service'])`.
 */
const isTypedAsSpawner = (references: References, binding: Variable): boolean => {
  return Array.some(binding.defs, ({ name }) => {
    return Option.exists(Option.fromNullishOr(name.typeAnnotation), (annotation) => {
      return pipe(references.sourceCode.getText(annotation), String.includes('ChildProcessSpawner'));
    });
  });
};

/**
 * Whether a function is the callback of `ChildProcessSpawner.ChildProcessSpawner.use(…)`, which is given the service.
 */
const isUseCallback = (references: References, node: ESTree.Node): boolean => {
  return Match.value(node.parent).pipe(
    Match.discriminator('type')('CallExpression', ({ callee }) => {
      return pipe(
        Option.liftPredicate(callee, isNodeOfType('MemberExpression')),
        Option.filter((member) => {
          return Option.contains(memberName(member), 'use');
        }),
        Option.exists((member) => {
          return isReferenceTo(references, member.object, SERVICE);
        }),
      );
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a binding is a parameter of the callback of `ChildProcessSpawner.ChildProcessSpawner.use(…)`.
 */
const isUseParameter = (references: References, binding: Variable): boolean => {
  return Array.some(binding.defs, ({ node, type }) => {
    return type === 'Parameter' && isUseCallback(references, node);
  });
};

/**
 * Whether an expression is a spawner: the service key, what is yielded from it, a `const` bound to that, or a name
 * declared with the service's type or as the parameter of the callback of its `use`.
 */
const isSpawner = (references: References, node: ESTree.Node, depth = 0): boolean => {
  if (isReferenceTo(references, node, SERVICE) || yieldsService(references, node)) {
    return true;
  }

  return pipe(
    Option.liftPredicate(unwrapTypedExpression(node), isNodeOfType('Identifier')),
    Option.flatMap((identifier) => {
      return resolveVariable(references.sourceCode, identifier);
    }),
    Option.exists((binding) => {
      if (isTypedAsSpawner(references, binding) || isUseParameter(references, binding)) {
        return true;
      }

      return (
        depth < ALIAS_LIMIT &&
        Option.exists(stableConstInitializer(binding), (initializer) => {
          return isSpawner(references, initializer, depth + 1);
        })
      );
    }),
  );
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
 * Whether a member reads `spawn` of a spawner outside the implementation of one.
 */
const isRawSpawnMember = (references: References, member: ESTree.MemberExpression): boolean => {
  if (!Option.contains(memberName(member), 'spawn')) {
    return false;
  }

  return isSpawner(references, member.object) && !isInsideSpawnerMake(references, member);
};

/**
 * Reports a read of the `spawn` method of a spawner, called or taken as a value.
 */
const reportSpawnMember = (context: Context, references: References, member: ESTree.MemberExpression) => {
  if (!isRawSpawnMember(references, member)) {
    return;
  }

  context.report({
    messageId: 'rawSpawn',
    node: member,
  });
};

/**
 * Whether a destructuring property takes `spawn`.
 */
const takesSpawn = (property: ESTree.ObjectPattern['properties'][number]): boolean => {
  return Match.value(property).pipe(
    Match.discriminator('type')('Property', (keyed) => {
      return keyed.key.type === 'Identifier' && keyed.key.name === 'spawn';
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Reports a destructuring that takes `spawn` out of a spawner: `const { spawn } = yield* ChildProcessSpawner.ChildProcessSpawner`.
 */
const reportSpawnPattern = (context: Context, references: References, declarator: ESTree.VariableDeclarator) => {
  const { id, init } = declarator;

  if (id.type !== 'ObjectPattern' || Predicate.isNull(init) || isInsideSpawnerMake(references, declarator)) {
    return;
  }

  if (!isSpawner(references, init)) {
    return;
  }

  Array.forEach(Array.filter(id.properties, takesSpawn), (property) => {
    context.report({
      messageId: 'rawSpawn',
      node: property,
    });
  });
};

/**
 * Reports a node that runs a command as an effect: a command is an effect whose evaluation calls `spawn`.
 */
const reportCommandRun = (context: Context, scope: MakeScope, node: ESTree.Node) => {
  if (!isCommandRunAsEffect(scope, node) || isInsideSpawnerMake(scope.references, node)) {
    return;
  }

  context.report({
    messageId: 'rawSpawn',
    node,
  });
};

/**
 * Bans `spawn` of the `ChildProcessSpawner` service outside the module of the shared process primitive: its handle
 * leaves every piped output nobody reads to fill its pipe, which blocks the child, and whether a handle is drained is a
 * property of how data flows through the code, which no lint rule can prove. Spawn through the primitive, which owns the
 * handle and reads every output to its end, or through the helpers of the service (`exitCode`, `string`, `lines`,
 * `streamString`, `streamLines`), which drain what they do not return. The rule sees the method read from the yielded
 * service, a `const` bound to it, a name declared with the service's type, the parameter of `use`, and a destructured
 * `spawn`; a spawner that comes from anywhere else is not seen. A command is itself an effect whose evaluation calls
 * `spawn`, so `yield*` of a command (written in place, bound to a `const`, or built by `ChildProcess.pipeTo`, `prefix`,
 * `setCwd` or `setEnv`), and a command given to an `Effect` function in an argument it runs, are reported too: the
 * effect itself, an element of an array, a property of the struct of `Effect.all`, or a command returned by a callback of
 * any other `Effect` function, which runs the effect its callback returns (`flatMap`, `tap`, `catchEager`, `scopedWith`,
 * `whileLoop`, …; only the value callbacks of `map*`, `match` and `matchCause` and their `Eager` forms, `zipWith`,
 * `orElseSucceed`, `let`, `updateService`, `withFiberSucceed`, `sync`, `failSync`, `try`, `tryPromise`, `promise`, `gen`,
 * `fn*` and the struct of `Effect.all` are not run), by a
 * `return` nested in its `if`, `try`, `switch` or loop blocks (not by a function declared inside), or by a function of the cases or options object it is given (`catchTags`, `matchEffect`,
 * `timeoutOrElse`, …); and a command piped into one. An argument that only holds a value is not run: the value of
 * `Effect.as`, the service of `provideService` (also curried), the values of `annotateLogs`, `annotateLogsScoped`,
 * `annotateSpans` and `annotateCurrentSpan`, and what `succeed`, `succeedSome`, `sync`, `fail`, `failSync`, `die`,
 * `fromNullishOr`, `isEffect` and the loggers are given.
 * `Stream.fromEffect(command)` and `Layer.effect(Tag, command)` are outside the model and are not reported. A pipeline is read
 * up to its first step that is no `ChildProcess` combinator, so `command.pipe(runProcess, Effect.tap(f))` is not. The implementation of a spawner
 * (`ChildProcessSpawner.make(…)`), which delegates to another's `spawn`, is allowed, as is the primitive's own module
 * (`packages/effect-kit/vite.config.ts`) and the CLI test of this package (`vite.config.ts` of `@studio/oxlint-config`),
 * which cannot depend on it.
 */
export const noRawChildProcessSpawn = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect', 'effect/process');

    const scope = {
      references,
      sourceCode: context.sourceCode,
    };

    return {
      CallExpression: (node) => {
        reportCommandRun(context, scope, node);
      },
      MemberExpression: (node) => {
        reportSpawnMember(context, references, node);
      },
      VariableDeclarator: (node) => {
        reportSpawnPattern(context, references, node);
      },
      YieldExpression: (node) => {
        reportCommandRun(context, scope, node);
      },
    };
  },
  meta: {
    docs: {
      description: "Require child processes to be spawned through the shared process primitive or the ChildProcessSpawner service's draining helpers, not its raw spawn.",
    },
    messages: {
      rawSpawn:
        "A raw `spawn` (also `yield*` of a command, which spawns it) returns a handle whose piped output nobody has to read, and a child that fills a pipe blocks. Run the process through `runProcess` from `@studio/effect-kit`, which reads stdout and stderr to their end, or through the service's helpers: `exitCode`, `string`, `lines`, `streamString` or `streamLines`, which drain what they do not return (stderr until stdout ends, unless `includeStderr`).",
    },
    type: 'problem',
  },
});
