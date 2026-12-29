import { Array, Function, Match, Option, pipe, Predicate } from 'effect';
import { defineRule, type ESTree, type SourceCode } from 'vite-plus/lint/plugins';

import { stableConstInitializer } from '../../shared/lib/const-initializers.ts';
import { isInsideBroadEffectHandler } from '../../shared/lib/effect/broad-catch-handlers.ts';
import { pipeCall } from '../../shared/lib/effect/pipe-calls.ts';
import { isTagRead } from '../../shared/lib/effect/tag-reads.ts';
import { comparedOperand, isStaticStringValue } from '../../shared/lib/equality-comparisons.ts';
import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { resolveVariable } from '../../shared/lib/scope.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * Whether an element of an array literal is a static string, not a hole or a spread.
 */
const isStaticStringElement = (element: ESTree.ArrayExpression['elements'][number]): boolean => {
  return Predicate.isNotNull(element) && isStaticStringValue(element);
};

/**
 * The deepest chain of `const` bindings followed to a list before giving up.
 */
const MAX_LIST_DEPTH = 8;

/**
 * The functions that build a collection from the values they are given.
 */
const COLLECTION_BUILDERS = ['Array.make', 'HashSet.make'];

/**
 * The functions that test a collection for a member, with the collection first and the member second.
 */
const MEMBERSHIP_FUNCTIONS = ['Array.contains', 'HashSet.has'];

/**
 * What a list is resolved against: the references of the file and the depth of the `const` chain already followed.
 */
interface ListSearch {
  readonly depth: number;
  readonly references: References;
}

/**
 * A membership test: the collection searched and the value looked for.
 */
interface MembershipTest {
  readonly list: ESTree.Node;
  readonly tested: ESTree.Node;
}

/**
 * Whether a call passes only static strings, and at least one.
 */
const isStaticStringArguments = (call: ESTree.CallExpression): boolean => {
  return Array.isReadonlyArrayNonEmpty(call.arguments) && Array.every(call.arguments, isStaticStringElement);
};

/**
 * Whether a node is a written-out, non-empty list of static strings:
 * `['Ready', 'Done']`, also `as const`, as `HashSet.make('Ready', 'Done')` or
 * `Array.make('Ready', 'Done')`, or a `const` that is never reassigned and holds one.
 */
const isStaticStringList = (search: ListSearch, node: ESTree.Node): boolean => {
  if (search.depth >= MAX_LIST_DEPTH) {
    return false;
  }

  return Match.value(unwrapSyntax(node)).pipe(
    Match.discriminator('type')('ArrayExpression', ({ elements }) => {
      return Array.isReadonlyArrayNonEmpty(elements) && Array.every(elements, isStaticStringElement);
    }),
    Match.discriminator('type')('CallExpression', (call) => {
      return isReferenceTo(search.references, call.callee, COLLECTION_BUILDERS) && isStaticStringArguments(call);
    }),
    Match.discriminator('type')('Identifier', (identifier) => {
      return pipe(
        resolveVariable(search.references.sourceCode, identifier),
        Option.flatMap(stableConstInitializer),
        Option.exists((initializer) => {
          return isStaticStringList(
            {
              ...search,
              depth: search.depth + 1,
            },
            initializer,
          );
        }),
      );
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The list a data-last membership test is applied to: the argument of the call that
 * applies it (`Array.contains(tag)(tags)`), or the value before it in the `pipe` that
 * holds it (`pipe(tags, Array.contains(tag))`, `tags.pipe(Array.contains(tag))`).
 */
const appliedList = (references: References, call: ESTree.CallExpression): Option.Option<ESTree.Node> => {
  const parent = Option.liftPredicate(call.parent, isNodeOfType('CallExpression'));

  const applied = Option.flatMap(
    Option.filter(parent, ({ callee }) => {
      return callee === call;
    }),
    ({ arguments: passed }) => {
      return Array.head(passed);
    },
  );

  const piped = Option.flatMap(
    Option.flatMap(parent, (holder) => {
      return pipeCall(references, holder);
    }),
    ({ steps, value }) => {
      return Option.map(
        Array.findFirstIndex(steps, (step) => {
          return step === call;
        }),
        (index) => {
          return Option.getOrElse(Array.get(steps, index - 1), Function.constant(value));
        },
      );
    },
  );

  return Option.orElse(applied, Function.constant(piped));
};

/**
 * The membership test a call makes: `list.includes(value)`, `Array.contains(list, value)` or `HashSet.has(set, value)`,
 * also in the data-last form `Array.contains(value)(list)` and as a step of a `pipe`
 * (`pipe(list, Array.contains(value))`); none for any other call.
 */
const membershipTest = (references: References, call: ESTree.CallExpression): Option.Option<MembershipTest> => {
  if (isReferenceTo(references, call.callee, MEMBERSHIP_FUNCTIONS)) {
    if (Predicate.isTupleOf(call.arguments, 1)) {
      return Option.zipWith(appliedList(references, call), Array.head(call.arguments), (list, tested) => {
        return {
          list,
          tested,
        };
      });
    }

    return Option.zipWith(Array.get(call.arguments, 0), Array.get(call.arguments, 1), (list, tested) => {
      return {
        list,
        tested,
      };
    });
  }

  return pipe(
    Option.liftPredicate(unwrapSyntax(call.callee), isNodeOfType('MemberExpression')),
    Option.filter((callee) => {
      return isMemberNamed(callee, 'includes');
    }),
    Option.zipWith(Array.head(call.arguments), (callee, tested) => {
      return {
        list: callee.object,
        tested,
      };
    }),
  );
};

/**
 * Whether a call tests a `_tag` read for membership in a written-out list of static strings, or a `const` holding one:
 * `['Ready', 'Done'].includes(value._tag)`, `Array.contains(tags, value._tag)`, `HashSet.has(tags, value._tag)`.
 */
const isTagListMembership = (references: References, call: ESTree.CallExpression): boolean => {
  return Option.exists(membershipTest(references, call), ({ list, tested }) => {
    return (
      isTagRead(references.sourceCode, tested) &&
      isStaticStringList(
        {
          depth: 0,
          references,
        },
        list,
      )
    );
  });
};

/**
 * Whether an equality comparison tests a `_tag` read against a static string.
 */
const isTagComparison = (sourceCode: SourceCode, node: ESTree.BinaryExpression): boolean => {
  return Option.exists(comparedOperand(node), (operand) => {
    return isTagRead(sourceCode, operand);
  });
};

/**
 * Requires `Match` or `Predicate` helpers instead of branching on `_tag` by hand: comparing a `_tag` read (a
 * member, also through `as`, `satisfies` or `!`, or a destructured `_tag`) with a static string, switching on one,
 * or testing it against a written-out list, or a `const` holding one (`['Ready', 'Done'].includes(value._tag)`,
 * `Array.contains(tags, value._tag)`, `HashSet.has(tags, value._tag)`). Comparisons inside broad Effect catch
 * handlers are left to `no-manual-effect-error-tag`.
 */
export const noManualTagComparison = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    /**
     * Reports a manual branch on `_tag`, unless a broad Effect catch handler holds it.
     */
    const report = (node: ESTree.Node, messageId: 'manualComparison' | 'manualSwitch') => {
      if (isInsideBroadEffectHandler(references, node)) {
        return;
      }

      context.report({
        messageId,
        node,
      });
    };

    return {
      BinaryExpression: (node) => {
        if (isTagComparison(context.sourceCode, node)) {
          report(node, 'manualComparison');
        }
      },
      CallExpression: (node) => {
        if (isTagListMembership(references, node)) {
          report(node, 'manualComparison');
        }
      },
      SwitchStatement: (node) => {
        if (isTagRead(context.sourceCode, node.discriminant)) {
          report(node, 'manualSwitch');
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Use Effect Match or Predicate helpers instead of manually branching on `_tag`.',
    },
    messages: {
      manualComparison: 'Use Match.tag/Match.tags for tagged-value branching, or, for a simple reusable predicate, the guard the module exports (`ChildProcess.isStandardCommand`) or Predicate.isTagged.',
      manualSwitch: 'Use Match.value(value).pipe(Match.tag/Match.tags/Match.tagsExhaustive) or the tagged enum `$match` helper instead of switching on `_tag`.',
    },
    type: 'problem',
  },
});
