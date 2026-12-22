import { Array, Function, Match, Option, pipe, Predicate } from 'effect';
import type { Definition, ESTree, Variable } from 'vite-plus/lint/plugins';

import { isAssertion, memberReadFrom } from './assertion-calls.ts';
import { isMemberNamed, memberName } from './member-name.ts';
import { type IdentifierNode, parentOfType } from './node-types.ts';
import { isReferenceStartingWith, isReferenceTo, type References } from './references.ts';
import { resolveVariable } from './scope.ts';
import { staticKeyName } from './static-name.ts';
import { unwrapSyntax } from './typed-wrappers.ts';

/**
 * The members of a narrowed value that say which failure it is: the cause of an `Exit`, the failure of a `Result`, the
 * message of a failure and the errors of a refused command line.
 */
const FAILURE_MEMBERS = ['cause', 'errors', 'failure', 'message'];

/**
 * The owners and prefixes of the functions that only print what they are given.
 */
const PRINTERS = ['console.', 'Console.', 'Effect.log'];

/**
 * How many names a value is followed through, which ends a constant that reads itself.
 */
const NAME_LIMIT = 5;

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
 * Whether a callee only prints what it is given.
 */
const isPrinter = (references: References, callee: ESTree.Node): boolean => {
  return Array.some(PRINTERS, (prefix) => {
    return isReferenceStartingWith(references, callee, prefix);
  });
};

/**
 * Whether a callee may assert what it is given: an assertion, or a function named on its own, as a helper of the test
 * and those of `@effect/vitest/utils` are.
 */
const mayAssert = (references: References, callee: ESTree.Node): boolean => {
  if (isAssertion(references, callee)) {
    return true;
  }

  return callee.type === 'Identifier' && !isReferenceTo(references, callee, ['pipe']);
};

/**
 * The places that read one of some bindings.
 */
const readsOf = (variables: readonly Variable[]): readonly ESTree.Node[] => {
  return Array.flatMap(variables, (variable) => {
    return Array.flatMap(variable.references, (reference) => {
      if (!reference.isRead()) {
        return [];
      }

      return [reference.identifier];
    });
  });
};

/**
 * Whether the value of an expression reaches an assertion, itself or through constants of the test, a condition the
 * test branches on, or the caller of the function that returns it. What is only printed or dropped reaches none.
 */
const reachesAssertion = (references: References, node: ESTree.Node, names = 0): boolean => {
  const { parent } = node;

  if (Predicate.isNullish(parent) || names > NAME_LIMIT) {
    return false;
  }

  return Match.value(parent).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      if (isPrinter(references, call.callee)) {
        return false;
      }

      return mayAssert(references, call.callee) || reachesAssertion(references, call, names);
    }),
    Match.discriminator('type')('VariableDeclarator', (declarator) => {
      return Array.some(readsOf(references.sourceCode.getDeclaredVariables(declarator)), (read) => {
        return reachesAssertion(references, read, names + 1);
      });
    }),
    Match.discriminator('type')('ArrowFunctionExpression', 'AssignmentExpression', 'IfStatement', 'ReturnStatement', 'SwitchStatement', Function.constTrue),
    Match.discriminator('type')('BlockStatement', 'ExpressionStatement', 'Program', Function.constFalse),
    Match.orElse((outer) => {
      return reachesAssertion(references, outer, names);
    }),
  );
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
 * Whether the test goes on to assert which failure a value read once is: it reads one of the {@link FAILURE_MEMBERS} of
 * it into an assertion.
 */
const assertsFailureOf = (references: References, value: ESTree.Node): boolean => {
  const member = Option.filter(memberReadFrom(value), (read) => {
    return Option.exists(memberName(read), (name) => {
      return Array.contains(FAILURE_MEMBERS, name);
    });
  });

  return Array.some([...Option.toArray(member), ...readsOf(failureBindings(references, value))], (read) => {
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
