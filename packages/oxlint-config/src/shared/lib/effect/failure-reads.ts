import { Array, Match, Option, pipe } from 'effect';
import type { Definition, ESTree, Variable } from 'vite-plus/lint/plugins';

import { readsOf } from '../declared-reads.ts';
import { isMemberNamed, memberName } from '../member-name.ts';
import { containsNode, type IdentifierNode, parentOfType } from '../node-types.ts';
import { isReferenceTo, type References } from '../references.ts';
import { resolveVariable } from '../scope.ts';
import { staticKeyName } from '../static-name.ts';
import { unwrapSyntax } from '../typed-wrappers.ts';
import { memberReadFrom } from '../vitest/assertion-calls.ts';
import { reachesAssertion } from '../vitest/assertion-flow.ts';
import { pipeCall } from './pipe-calls.ts';

/**
 * The members of a narrowed value that say which failure it is: the cause of an `Exit`, the failure of a `Result`, the
 * message of a failure and the errors of a refused command line.
 */
const FAILURE_MEMBERS = ['cause', 'errors', 'failure', 'message'];

/**
 * The functions of `effect` that read which failure an `Exit` or a `Result` holds.
 */
const FAILURE_READERS = ['Exit.findDefect', 'Exit.findError', 'Exit.findErrorOption', 'Exit.getCause', 'Result.getFailure'];

/**
 * The assertions of `@effect/vitest/utils` that compare the failure of an `Exit` or a `Result` with the one expected.
 */
const FAILURE_ASSERTIONS = ['assertExitFailure', 'assertFailure'];

/**
 * A value read from a binding: the binding's name, then the members read from it in order (`run.exit`).
 */
interface ReadPath {
  readonly members: readonly string[];
  readonly root: IdentifierNode;
}

/**
 * The binding and the members an expression reads its value through; none for a call and any other expression.
 */
const readPath = (expression: ESTree.Node): Option.Option<ReadPath> => {
  return Match.value(unwrapSyntax(expression)).pipe(
    Match.withReturnType<Option.Option<ReadPath>>(),
    Match.discriminator('type')('Identifier', (root) => {
      return Option.some({
        members: [],
        root,
      });
    }),
    Match.discriminator('type')('MemberExpression', (member) => {
      return Option.zipWith(readPath(member.object), memberName(member), ({ members, root }, name) => {
        return {
          members: Array.append(members, name),
          root,
        };
      });
    }),
    Match.orElse(Option.none<ReadPath>),
  );
};

/**
 * What the code reads at the same members of a binding, from one of its uses.
 */
const readAlong = (use: ESTree.Node, members: readonly string[]): Option.Option<ESTree.Node> => {
  return Array.reduce(members, Option.some(use), (read, name) => {
    return pipe(
      read,
      Option.flatMap(memberReadFrom),
      Option.filter((member) => {
        return isMemberNamed(member, name);
      }),
    );
  });
};

/**
 * Whether a definition takes one of the {@link FAILURE_MEMBERS} out of the value it destructures.
 */
const takesFailure = ({ name: local }: Definition): boolean => {
  return pipe(
    parentOfType(local, 'Property'),
    Option.flatMap(staticKeyName),
    Option.exists((name) => {
      return Array.contains(FAILURE_MEMBERS, name);
    }),
  );
};

/**
 * The bindings a declaration takes the {@link FAILURE_MEMBERS} of a value into: `cause` of `const { cause } = exit`.
 */
const failureBindings = ({ sourceCode }: References, value: ESTree.Node): readonly Variable[] => {
  return pipe(
    Option.toArray(parentOfType(value, 'VariableDeclarator')),
    Array.flatMap((declarator) => {
      return sourceCode.getDeclaredVariables(declarator);
    }),
    Array.filter(({ defs }) => {
      return Array.some(defs, takesFailure);
    }),
  );
};

/**
 * The call that reads which failure a value holds, given the value as its first argument
 * (`Exit.findErrorOption(exit)`) or as the first step of its pipe (`exit.pipe(Exit.findErrorOption, …)`).
 */
const failureReader = (references: References, value: ESTree.Node): Option.Option<ESTree.CallExpression> => {
  const piped = Option.flatMap(memberReadFrom(value), (method) => {
    return parentOfType(method, 'CallExpression');
  });

  return pipe(
    Option.orElse(piped, () => {
      return parentOfType(value, 'CallExpression');
    }),
    Option.filter((call) => {
      const reader = Option.match(pipeCall(references, call), {
        onNone: () => {
          return Option.some<ESTree.Node>(call.callee);
        },
        onSome: ({ steps }) => {
          return Array.head(steps);
        },
      });

      return Option.exists(reader, (callee) => {
        return isReferenceTo(references, callee, FAILURE_READERS);
      });
    }),
  );
};

/**
 * Whether a value is given to one of the {@link FAILURE_ASSERTIONS} as what it checks.
 */
const isAssertedWhole = (references: References, value: ESTree.Node): boolean => {
  return Option.exists(parentOfType(value, 'CallExpression'), (call) => {
    return containsNode(Array.head(call.arguments), value) && isReferenceTo(references, call.callee, FAILURE_ASSERTIONS);
  });
};

/**
 * Whether the test goes on to assert which failure a value read once is: it reads one
 * of the {@link FAILURE_MEMBERS} of it, or what one of the {@link FAILURE_READERS}
 * finds in it, into an assertion, or asserts it whole ({@link isAssertedWhole}).
 */
const assertsFailureOf = (references: References, value: ESTree.Node): boolean => {
  if (isAssertedWhole(references, value)) {
    return true;
  }

  const member = Option.filter(memberReadFrom(value), (read) => {
    return Option.exists(memberName(read), (name) => {
      return Array.contains(FAILURE_MEMBERS, name);
    });
  });

  return Array.some([...Option.toArray(member), ...Option.toArray(failureReader(references, value)), ...readsOf(failureBindings(references, value))], (read) => {
    return reachesAssertion(references, read);
  });
};

/**
 * Whether the file asserts from a value which failure it is, so that a test of its kind only narrows it for that
 * assertion (`assertTrue(Result.isFailure(decoded))` before `assert.include(decoded.failure.message, …)`).
 */
export const isNarrowedForAssertion = (references: References, value: ESTree.Node): boolean => {
  return Option.exists(readPath(value), ({ members, root }) => {
    const uses = readsOf(Option.toArray(resolveVariable(references.sourceCode, root)));

    return Array.some(uses, (use) => {
      return Option.exists(readAlong(use, members), (read) => {
        return assertsFailureOf(references, read);
      });
    });
  });
};
