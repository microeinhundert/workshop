import { Array, Match, Option, pipe } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { stableConstInitializer } from '../../shared/lib/local-definitions.ts';
import { memberName } from '../../shared/lib/member-name.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageReferences, type References } from '../../shared/lib/references.ts';
import { resolveVariable } from '../../shared/lib/scope.ts';
import { unwrapTypedExpression } from '../../shared/lib/typed-wrappers.ts';

/**
 * The `Semaphore` module functions that take or release permits by hand.
 */
const MANUAL_PERMIT_FUNCTIONS = ['Semaphore.release', 'Semaphore.releaseAll', 'Semaphore.take', 'Semaphore.takeIfAvailable'];

/**
 * The methods of a `Semaphore` that take or release permits by hand.
 */
const MANUAL_PERMIT_METHODS = ['release', 'take', 'takeIfAvailable'];

/**
 * The property of a `Semaphore` that is an effect releasing every permit the semaphore holds.
 */
const RELEASE_ALL_PROPERTY = 'releaseAll';

/**
 * The `Semaphore` constructors, whose result a binding holds as a semaphore.
 */
const SEMAPHORE_CONSTRUCTORS = ['Semaphore.make', 'Semaphore.makeUnsafe'];

/**
 * The expression a constant's initializer builds its value with: the argument of `yield* …`, the initializer otherwise.
 */
const builtValue = (initializer: ESTree.Expression): ESTree.Node => {
  return Match.value(unwrapTypedExpression(initializer)).pipe(
    Match.withReturnType<ESTree.Node>(),
    Match.when(
      {
        delegate: true,
        type: 'YieldExpression',
      },
      (yielded) => {
        return yielded.argument ?? yielded;
      },
    ),
    Match.orElse((value) => {
      return value;
    }),
  );
};

/**
 * Whether an expression constructs a semaphore, `Semaphore.makeUnsafe(1)` or `Semaphore.make(1)`.
 */
const isSemaphoreConstruction = (references: References, node: ESTree.Node): boolean => {
  return node.type === 'CallExpression' && isReferenceTo(references, node.callee, SEMAPHORE_CONSTRUCTORS);
};

/**
 * Whether an expression names a constant that holds a semaphore it constructs, as
 * `const permit = Semaphore.makeUnsafe(1)` and `const permit = yield* Semaphore.make(1)` do.
 */
const isSemaphoreBinding = (references: References, node: ESTree.Node): boolean => {
  return pipe(
    Option.liftPredicate(node, isNodeOfType('Identifier')),
    Option.flatMap((identifier) => {
      return resolveVariable(references.sourceCode, identifier);
    }),
    Option.flatMap(stableConstInitializer),
    Option.exists((initializer) => {
      return isSemaphoreConstruction(references, builtValue(initializer));
    }),
  );
};

/**
 * Whether a member reads a manual permit method, `take`, `takeIfAvailable` or `release`.
 */
const isPermitMethod = (member: ESTree.MemberExpression): boolean => {
  return Option.exists(memberName(member), (name) => {
    return Array.contains(MANUAL_PERMIT_METHODS, name);
  });
};

/**
 * Whether a callee calls a manual permit method on a semaphore binding, `permit.take(1)`.
 */
const isManualPermitMethod = (references: References, callee: ESTree.Node): boolean => {
  return Option.exists(Option.liftPredicate(callee, isNodeOfType('MemberExpression')), (member) => {
    return isPermitMethod(member) && isSemaphoreBinding(references, unwrapTypedExpression(member.object));
  });
};

/**
 * Reports a call that takes or releases semaphore permits by hand.
 */
const reportManualPermit = (context: Context, references: References, call: ESTree.CallExpression) => {
  if (!isReferenceTo(references, call.callee, MANUAL_PERMIT_FUNCTIONS) && !isManualPermitMethod(references, call.callee)) {
    return;
  }

  context.report({
    messageId: 'manualPermit',
    node: call,
  });
};

/**
 * Reports a call that constructs a semaphore, `Semaphore.make(1)` or `Semaphore.makeUnsafe(1)`.
 */
const reportConstruction = (context: Context, references: References, call: ESTree.CallExpression) => {
  if (!isSemaphoreConstruction(references, call)) {
    return;
  }

  context.report({
    messageId: 'semaphoreConstruction',
    node: call,
  });
};

/**
 * Reports a read of the `releaseAll` effect of a semaphore binding, `yield* permit.releaseAll`.
 */
const reportReleaseAll = (context: Context, references: References, member: ESTree.MemberExpression) => {
  const isReleaseAll = Option.contains(memberName(member), RELEASE_ALL_PROPERTY);

  if (!isReleaseAll || !isSemaphoreBinding(references, unwrapTypedExpression(member.object))) {
    return;
  }

  context.report({
    messageId: 'manualPermit',
    node: member,
  });
};

/**
 * Bans taking and releasing `Semaphore` permits by hand (`take`, `takeIfAvailable`, `release`, as a `Semaphore` module
 * function or as a method of a constant that holds a constructed semaphore, and the `releaseAll` property of one):
 * Effect's documentation of `Semaphore.release` asks a manual `take` and `release` to keep the permit counts balanced,
 * which an interruption or a failure between them breaks, and `withPermits` and `withPermitsIfAvailable` release the
 * permits however the effect ends. It also bans constructing a semaphore (`Semaphore.make`, `Semaphore.makeUnsafe`): a
 * limit shared across requests is a `fairPermitLine`.
 */
export const noManualSemaphorePermits = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        reportManualPermit(context, references, node);
        reportConstruction(context, references, node);
      },
      MemberExpression: (node) => {
        reportReleaseAll(context, references, node);
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow taking and releasing Semaphore permits by hand, and constructing a Semaphore; use withPermits for a held one and fairPermitLine for a shared limit.',
    },
    messages: {
      manualPermit: 'Permits taken or released by hand stay unbalanced when the effect fails or is interrupted in between. Run the effect with `semaphore.withPermits(n)(effect)`, or `withPermitsIfAvailable(n)` when it must not wait.',
      semaphoreConstruction:
        'A limit shared across Workers requests is taken through the fair permit line of `src/shared/lib/fair-permit-line.ts` (`fairPermitLine({ permits, checkInterval, maxWait, staleAge })`, whose `withPermit(busy)` fails with `busy()` when the wait is too long), not a `Semaphore`, which has no wait bound and no fairness across requests. A module in `scripts/` or `tooling/` is not checked by this rule and holds its own limit with a `Semaphore` (`const semaphore = yield* Semaphore.make(1);`), running each effect through `semaphore.withPermits(1)(effect)`; a source module outside Workers that needs one turns this rule off for the file in its package configuration, with the reason.',
    },
    type: 'problem',
  },
});
