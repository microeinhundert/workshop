import { Option, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { pipedSteps } from '../../shared/lib/effect/pipe-calls.ts';
import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { listContainsNode } from '../../shared/lib/node-types.ts';
import { packageReferences, referencePath, type References } from '../../shared/lib/references.ts';

/**
 * Whether a call is `Union.match({ … })`, the data-last form of a union's `match` (a `Schema.TaggedUnion` or a union
 * built from one) given its cases as one object literal: a call whose receiver is a plain name that no import of
 * `effect` or `@effect/ui` provides (`Option.match({ … })` and `Boolean.match({ … })` are Effect functions, which
 * `no-immediate-data-last-call` and `prefer-pipe` already read, and `Command.match({ onFailure, onSuccess })` of
 * `@effect/ui` is its own data-last form). A member receiver (`Ui.Command.match({ … })`) is never reported.
 */
const isDataLastUnionMatch = (references: References, node: ESTree.CallExpression): boolean => {
  const { arguments: args, callee } = node;

  if (callee.type !== 'MemberExpression' || !isMemberNamed(callee, 'match') || !Predicate.isTupleOf(args, 1)) {
    return false;
  }

  if (args[0].type !== 'ObjectExpression' || callee.object.type !== 'Identifier') {
    return false;
  }

  return Option.isNone(referencePath(references, callee.object));
};

/**
 * Whether a data-last `match` is applied to its value where it stands: it is a step of a `pipe`, or it is itself the
 * callee of a call.
 */
const isAppliedOnTheSpot = (references: References, node: ESTree.CallExpression): boolean => {
  const { parent } = node;

  if (parent.type !== 'CallExpression') {
    return false;
  }

  return parent.callee === node || listContainsNode(pipedSteps(references, parent), node);
};

/**
 * Requires the value at hand to be passed to a union's `match` as its first argument, `Union.match(value, { … })`,
 * instead of piped into the data-last form (`pipe(value, Union.match({ … }))`, `Union.match({ … })(value)`). The
 * data-last form stays where no value is at hand and a function is needed: a definition (`export const title =
 * Union.match({ … })`), an argument (`Array.map(rows, Union.match({ … }))`) or a function that returns it.
 */
export const preferUnionMatchDataFirst = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, 'effect', '@effect/ui');

    return {
      CallExpression: (node) => {
        if (!isDataLastUnionMatch(references, node) || !isAppliedOnTheSpot(references, node)) {
          return;
        }

        context.report({
          messageId: 'dataFirst',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: "Require a union's `match` to take the value at hand first, not to be piped into its data-last form.",
    },
    messages: {
      dataFirst: 'The value is at hand: write `Union.match(value, { … })` instead of piping it into `Union.match({ … })` (the data-last form is for a definition or a function argument).',
    },
    type: 'suggestion',
  },
});
