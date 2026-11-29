import { Array, Function, HashSet, Match, Option, pipe } from 'effect';
import { defineRule, type ESTree, type SourceCode, type Variable } from 'vite-plus/lint/plugins';

import { memberName } from '../../shared/lib/member-name.ts';
import { pipedStreams } from '../../shared/lib/spawn-commands.ts';
import { staticKeyName } from '../../shared/lib/static-name.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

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
 * The spawn call a pipeline wraps: the receiver of `.pipe(…)` (`spawner.spawn(command).pipe(Effect.mapError(…))`) or
 * the first argument of a wrapper (`Effect.catch(spawner.spawn(command), recover)`).
 */
const wrappedSpawn = (call: ESTree.CallExpression): Option.Option<ESTree.Expression> => {
  if (call.callee.type === 'MemberExpression' && Option.contains(memberName(call.callee), 'pipe')) {
    return Option.some(call.callee.object);
  }

  return pipe(
    Array.head(call.arguments),
    Option.filter((first): first is ESTree.Expression => {
      return first.type !== 'SpreadElement';
    }),
  );
};

/**
 * The call of a spawner's `spawn` that a declaration's `yield*` runs, directly (`yield* spawner.spawn(command)`), at the
 * start of a pipeline or inside a wrapper.
 */
const spawnCall = (expression: ESTree.Expression): Option.Option<ESTree.CallExpression> => {
  return Match.value(unwrapSyntax(expression)).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      if (isSpawnMember(call.callee)) {
        return Option.some(call);
      }

      return Option.flatMap(wrappedSpawn(call), spawnCall);
    }),
    Match.orElse(Option.none<ESTree.CallExpression>),
  );
};

/**
 * The spawn call a `const handle = yield* …` declaration runs.
 */
const spawnedHandle = (declarator: ESTree.VariableDeclarator): Option.Option<ESTree.CallExpression> => {
  return pipe(
    Option.fromNullishOr(declarator.init),
    Option.filter((init): init is ESTree.YieldExpression => {
      return init.type === 'YieldExpression' && init.delegate;
    }),
    Option.flatMap(({ argument }) => {
      return Option.flatMap(Option.fromNullishOr(argument), spawnCall);
    }),
  );
};

/**
 * The output members a handle's property reads name.
 */
const readsOf = (variable: Variable): readonly string[] => {
  return Array.flatMap(variable.references, (reference) => {
    return pipe(
      Option.fromNullishOr(reference.identifier.parent),
      Option.filter((parent): parent is ESTree.MemberExpression => {
        return parent.type === 'MemberExpression' && parent.object === reference.identifier;
      }),
      Option.flatMap(memberName),
      Option.toArray,
    );
  });
};

/**
 * The members a destructuring pattern takes from the handle; none for a pattern with a rest element, which takes
 * everything.
 */
const destructuredMembers = (pattern: ESTree.ObjectPattern): Option.Option<readonly string[]> => {
  const hasRest = Array.some(pattern.properties, (property) => {
    return property.type === 'RestElement';
  });

  if (hasRest) {
    return Option.none();
  }

  return Option.some(
    Array.flatMap(pattern.properties, (property) => {
      return Match.value(property).pipe(
        Match.discriminator('type')('Property', (keyed) => {
          return Option.toArray(staticKeyName(keyed));
        }),
        Match.orElse(Function.constant<readonly string[]>([])),
      );
    }),
  );
};

/**
 * The output members a handle binding reads, through a plain name or a destructuring; none when it cannot be told (a
 * rest element).
 */
const readMembers = (sourceCode: SourceCode, declarator: ESTree.VariableDeclarator): Option.Option<HashSet.HashSet<string>> => {
  const named = Match.value(declarator.id).pipe(
    Match.discriminator('type')('ObjectPattern', destructuredMembers),
    Match.orElse(() => {
      return Option.some(Array.flatMap(sourceCode.getDeclaredVariables(declarator), readsOf));
    }),
  );

  return Option.map(named, (names) => {
    return HashSet.fromIterable(
      Array.filter(names, (name) => {
        return HashSet.has(OUTPUT_MEMBERS, name);
      }),
    );
  });
};

/**
 * Whether the reads of a handle empty the pipes it has: `all`, or every piped stream.
 */
const drainsPipes = (members: HashSet.HashSet<string>, piped: readonly string[]): boolean => {
  return (
    HashSet.has(members, 'all') ||
    Array.every(piped, (stream) => {
      return HashSet.has(members, stream);
    })
  );
};

/**
 * Requires a spawned process to have every piped output read: `stdout` and `stderr` both (or `all`, both interleaved),
 * unless its command sets a stream to `'ignore'` or `'inherit'` (also as `{ stream: 'ignore' }`). A child's pipe is
 * emptied only by a reader, so a child that writes more than the pipe holds blocks and its run never ends; reading
 * only the exit code leaves both pipes full. The rule reads a handle bound by `const handle = yield* spawner.spawn(command)`
 * or destructured from it (also at the start of a pipeline or inside a wrapper such as `Effect.catch`) in the function
 * that declares it, for a command written in place as `ChildProcess.make(…)`, tagging a template or bound to a `const`;
 * a command it cannot see is not checked. Use `spawner.string`, `spawner.lines`, `spawner.streamString` or
 * `spawner.exitCode` where only the output or the exit code matters: they drain what they do not return.
 */
export const requireChildProcessStderrDrain = defineRule({
  create: (context) => {
    return {
      VariableDeclarator: (node) => {
        const piped = Option.flatMap(spawnedHandle(node), (spawn) => {
          return Option.flatMap(Array.head(spawn.arguments), (command) => {
            return pipedStreams(context.sourceCode, command);
          });
        });

        const undrained = Option.exists(Option.all([piped, readMembers(context.sourceCode, node)]), ([streams, members]) => {
          return Array.isReadonlyArrayNonEmpty(streams) && !drainsPipes(members, streams);
        });

        if (undrained) {
          context.report({
            messageId: 'undrainedPipe',
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Require every piped output of a spawned process to be read, or the stream to be ignored or inherited.',
    },
    messages: {
      undrainedPipe:
        "This process handle leaves a piped `stdout` or `stderr` unread, so a child that fills the pipe blocks and the run never ends. Read both (`handle.stdout` and `handle.stderr`, or `handle.all`), set the stream to `'ignore'` or `'inherit'` on the command, or use `spawner.string` or `spawner.exitCode`, which drain what they do not return.",
    },
    type: 'problem',
  },
});
