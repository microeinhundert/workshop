import { Array, Function, Option, pipe, Predicate, String } from 'effect';
import { defineRule, type ESTree, type SourceCode } from 'vite-plus/lint/plugins';

import { holdsNode } from '../../shared/lib/child-nodes.ts';
import { enclosingBoundary } from '../../shared/lib/function-boundary.ts';
import { ancestorsBelowProgram } from '../../shared/lib/node-ancestors.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageReferences, type References } from '../../shared/lib/references.ts';
import { testClockTestBody } from '../../shared/lib/vitest/vitest-scoped-tests.ts';
import { vitestReferences } from '../../shared/lib/vitest/vitest-testers.ts';

/**
 * `TestClock.withLive`, imported from `effect/testing` or read from it.
 */
const WITH_LIVE = ['TestClock.withLive'];

/**
 * The effect that waits for a time.
 */
const SLEEP = ['Effect.sleep'];

/**
 * The comment that states why a test must wait on real time: `// Live clock: <why>`,
 * or a line of the block comment a constant of the module has.
 */
const EXCEPTION_COMMENT = /^[\s*]*Live clock:\s*\S/mu;

/**
 * Whether a node is a statement or a declaration, which ends the search for an exception comment.
 */
const isStatement = (node: ESTree.Node): boolean => {
  return pipe(node.type, String.endsWith('Statement')) || pipe(node.type, String.endsWith('Declaration'));
};

/**
 * The nodes an exception comment may stand before: the node itself
 * and its ancestors up to the innermost statement that holds it.
 */
const commentOwners = (node: ESTree.Node): readonly ESTree.Node[] => {
  const ancestors = ancestorsBelowProgram(node);

  const statement = Array.findFirstIndex(ancestors, isStatement);

  return [
    node,
    ...Option.match(statement, {
      onNone: Function.constant(ancestors),
      onSome: (index) => {
        return Array.take(ancestors, index + 1);
      },
    }),
  ];
};

/**
 * Whether a `// Live clock: <why>` comment stands before the node or the statement that holds it.
 */
const hasExceptionComment = (sourceCode: SourceCode, node: ESTree.Node): boolean => {
  return Array.some(commentOwners(node), (owner) => {
    return Array.some(sourceCode.getCommentsBefore(owner), (comment) => {
      return EXCEPTION_COMMENT.test(comment.value);
    });
  });
};

/**
 * Whether a node sits in the body of an `it.effect` test, which runs on the test clock.
 */
const isInTestClockBody = (references: References, node: ESTree.Node): boolean => {
  return Array.some(ancestorsBelowProgram(node), (ancestor) => {
    const { parent } = ancestor;

    if (Predicate.isNull(parent) || parent.type !== 'CallExpression') {
      return false;
    }

    return Option.contains(testClockTestBody(references, parent), ancestor);
  });
};

/**
 * What a rule run reads names through: the references to Effect and to Vitest, and the source they are read in.
 */
interface Names {
  readonly effect: References;
  readonly sourceCode: SourceCode;
  readonly vitest: References;
}

/**
 * The `const` of the module whose value a node is part of: none for a node in a function, which runs only when it is
 * called, or in a declaration that is not the module's own.
 */
const heldIn = (node: ESTree.Node): Option.Option<ESTree.VariableDeclarator> => {
  if (enclosingBoundary(node).type !== 'Program') {
    return Option.none();
  }

  return Array.findFirst(ancestorsBelowProgram(node), isNodeOfType('VariableDeclarator'));
};

/**
 * Whether a constant of the module holds a sleep.
 */
const holdsSleep = ({ effect, sourceCode }: Names, declarator: ESTree.VariableDeclarator): boolean => {
  return holdsNode(declarator, sourceCode.visitorKeys, (node) => {
    return isReferenceTo(effect, node, SLEEP);
  });
};

/**
 * Whether the body of an `it.effect` test names a constant of the module.
 */
const isNamedInTestClockBody = ({ sourceCode, vitest }: Names, declarator: ESTree.VariableDeclarator): boolean => {
  return pipe(
    sourceCode.getDeclaredVariables(declarator),
    Array.flatMap(({ references }) => {
      return references;
    }),
    Array.some(({ identifier }) => {
      return isInTestClockBody(vitest, identifier);
    }),
  );
};

/**
 * Whether a node is in a delay on real time that a constant of the module holds and an `it.effect` body waits for.
 */
const isInHeldDelay = (names: Names, node: ESTree.Node): boolean => {
  return Option.exists(heldIn(node), (declarator) => {
    return holdsSleep(names, declarator) && isNamedInTestClockBody(names, declarator);
  });
};

/**
 * Bans `TestClock.withLive` in an `it.effect` body: it makes the test wait on real time and the machine's
 * timers instead of moving the test clock, which is slow and fails on a loaded machine. The `TestClock`
 * documentation prescribes forking the effect that sleeps, `TestClock.adjust` past its wait, and joining
 * it. A test that must wait on a real child process, whose deadline never comes on the test clock, states
 * why in a `// Live clock: <why>` comment before the statement that holds it. A delay on real time that a
 * constant of the module holds (`const settle = TestClock.withLive(Effect.sleep(…))`) is reported once,
 * where it is made, when an `it.effect` body names it; a constant that only reads the live clock
 * (`TestClock.withLive(DateTime.now)`) waits for nothing. A helper function outside a test body, one
 * imported from another module, and `it.live`, which runs on the live clock anyway, are not checked.
 */
export const noLiveClockInEffectTests = defineRule({
  create: (context) => {
    const names: Names = {
      effect: packageReferences(context.sourceCode, 'effect', 'effect/testing'),
      sourceCode: context.sourceCode,
      vitest: vitestReferences(context.sourceCode),
    };

    /**
     * Reports a read of `TestClock.withLive` that an `it.effect` body waits on and no exception comment explains.
     */
    const check = (node: ESTree.MemberExpression) => {
      if (!isReferenceTo(names.effect, node, WITH_LIVE) || hasExceptionComment(context.sourceCode, node)) {
        return;
      }

      if (isInTestClockBody(names.vitest, node) || isInHeldDelay(names, node)) {
        context.report({
          messageId: 'liveClock',
          node,
        });
      }
    };

    return {
      MemberExpression: check,
    };
  },
  meta: {
    docs: {
      description: 'Disallow TestClock.withLive in an it.effect body; move the test clock with TestClock.adjust.',
    },
    messages: {
      liveClock:
        '`TestClock.withLive` in an `it.effect` body, or in a constant one names, waits on real time, which is slow and fails on a loaded machine. Fork the effect that sleeps, move the test clock past its wait with `TestClock.adjust`, then join it. A test that must wait on a real child process, whose deadline never comes on the test clock, states why in a `// Live clock: <why>` comment on the line above the statement that holds the call (or above the call itself); a suite of such tests passes `excludeTestServices: true` to its top-level `layer(…)` instead.',
    },
    type: 'problem',
  },
});
