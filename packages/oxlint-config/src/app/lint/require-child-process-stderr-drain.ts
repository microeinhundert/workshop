import { Array, HashSet, Match, Option, pipe } from 'effect';
import { defineRule, type ESTree, type SourceCode } from 'vite-plus/lint/plugins';

import { memberName } from '../../shared/lib/member-name.ts';
import { staticKeyName, staticString } from '../../shared/lib/static-name.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The values of the `stderr` option that leave nothing in the pipe to drain.
 */
const UNPIPED = HashSet.make('ignore', 'inherit');

/**
 * The members of a handle that hold output a reader has to drain.
 */
const OUTPUT_MEMBERS = HashSet.make('all', 'stderr', 'stdout');

/**
 * Whether a callee is a member named `spawn`.
 */
const isSpawnMember = (callee: ESTree.Node): boolean => {
  return callee.type === 'MemberExpression' && Option.contains(memberName(callee), 'spawn');
};

/**
 * The call of a spawner's `spawn` that a declaration's `yield*` runs, directly (`yield* spawner.spawn(command)`) or as
 * the first argument of a wrapper (`yield* Effect.catch(spawner.spawn(command), recover)`).
 */
const spawnCall = (expression: ESTree.Expression): Option.Option<ESTree.CallExpression> => {
  return Match.value(unwrapSyntax(expression)).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      if (isSpawnMember(call.callee)) {
        return Option.some(call);
      }

      return pipe(
        Array.head(call.arguments),
        Option.filter((first): first is ESTree.Expression => {
          return first.type !== 'SpreadElement';
        }),
        Option.flatMap(spawnCall),
      );
    }),
    Match.orElse(Option.none<ESTree.CallExpression>),
  );
};

/**
 * The spawn call a `const handle = yield* …` declaration runs, with the plain name it binds.
 */
const spawnedHandle = (declarator: ESTree.VariableDeclarator): Option.Option<ESTree.CallExpression> => {
  return pipe(
    Option.fromNullishOr(declarator.init),
    Option.filter((init): init is ESTree.YieldExpression => {
      return init.type === 'YieldExpression' && init.delegate;
    }),
    Option.filter(() => {
      return declarator.id.type === 'Identifier';
    }),
    Option.flatMap(({ argument }) => {
      return Option.flatMap(Option.fromNullishOr(argument), spawnCall);
    }),
  );
};

/**
 * Whether an object member is `stderr` set to a value that leaves no pipe.
 */
const isUnpipedStderr = (property: ESTree.ObjectExpression['properties'][number]): boolean => {
  if (property.type !== 'Property' || !Option.contains(staticKeyName(property), 'stderr')) {
    return false;
  }

  return Option.exists(staticString(property.value), (value) => {
    return HashSet.has(UNPIPED, value);
  });
};

/**
 * Whether an object of options sets `stderr` to a value that leaves no pipe, `'ignore'` or `'inherit'`.
 */
const unpipesStderr = (options: ESTree.Node): boolean => {
  return options.type === 'ObjectExpression' && Array.some(options.properties, isUnpipedStderr);
};

/**
 * Whether the command a spawn call runs is written in place with `stderr` unpiped: `spawn(ChildProcess.make(…, {
 * stderr: 'ignore' }))`.
 */
const spawnsWithoutStderr = (spawn: ESTree.CallExpression): boolean => {
  return Option.exists(Array.head(spawn.arguments), (command) => {
    return command.type === 'CallExpression' && Array.some(command.arguments, unpipesStderr);
  });
};

/**
 * The output members (`stdout`, `stderr`, `all`) a handle's reads name.
 */
const readMembers = (sourceCode: SourceCode, declarator: ESTree.VariableDeclarator): HashSet.HashSet<string> => {
  return pipe(
    sourceCode.getDeclaredVariables(declarator),
    Array.flatMap((variable) => {
      return variable.references;
    }),
    Array.flatMap((reference) => {
      return pipe(
        Option.fromNullishOr(reference.identifier.parent),
        Option.filter((parent): parent is ESTree.MemberExpression => {
          return parent.type === 'MemberExpression' && parent.object === reference.identifier;
        }),
        Option.flatMap(memberName),
        Option.filter((name) => {
          return HashSet.has(OUTPUT_MEMBERS, name);
        }),
        Option.toArray,
      );
    }),
    HashSet.fromIterable<string>,
  );
};

/**
 * Whether a handle's reads take `stdout` without `stderr` or `all`.
 */
const readsOnlyStdout = (members: HashSet.HashSet<string>): boolean => {
  const drained = Array.some(['all', 'stderr'], (name) => {
    return HashSet.has(members, name);
  });

  return HashSet.has(members, 'stdout') && !drained;
};

/**
 * Requires a process whose `stdout` is read to have its `stderr` read too (or `all`, both interleaved), unless its
 * command sets `stderr` to `'ignore'` or `'inherit'`. A child's stderr is a pipe nothing empties unless the code does,
 * so a child that writes more than the pipe holds blocks and its run never ends. The rule reads a handle bound by
 * `const handle = yield* spawner.spawn(command)` (also inside a wrapper such as `Effect.catch`) in the function that
 * declares it; use `spawner.string`, `spawner.lines` or `streamString` where only the output matters, which drain it.
 */
export const requireChildProcessStderrDrain = defineRule({
  create: (context) => {
    return {
      VariableDeclarator: (node) => {
        const spawn = spawnedHandle(node);

        if (Option.isNone(spawn) || spawnsWithoutStderr(spawn.value) || !readsOnlyStdout(readMembers(context.sourceCode, node))) {
          return;
        }

        context.report({
          messageId: 'undrainedStderr',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require the stderr of a spawned process to be read when its stdout is, or to be ignored or inherited.',
    },
    messages: {
      undrainedStderr:
        "This process handle reads `stdout` but never `stderr` or `all`, so a child that fills the stderr pipe blocks and the run never ends. Read `handle.stderr` (or `handle.all`) as well, set `stderr: 'ignore'` or `'inherit'` on the command, or use `spawner.string`, which drains it.",
    },
    type: 'problem',
  },
});
