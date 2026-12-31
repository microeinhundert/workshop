import { Array, Function, Match, Option, pipe, type Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { holdsNode, type VisitorKeys } from '../../shared/lib/child-nodes.ts';
import { identifierName, isIdentifierNamed } from '../../shared/lib/identifier-name.ts';
import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { ancestorsBelowProgram } from '../../shared/lib/node-ancestors.ts';
import { isFunctionLike } from '../../shared/lib/node-types.ts';
import { staticKeyName } from '../../shared/lib/static-name.ts';

/**
 * What a story's test presses, clicks and types with: Storybook's own two objects, and the real keys of the shell.
 */
const ACTORS = ['fireEvent', 'pressKeys', 'userEvent'];

/**
 * Whether an expression is one of the actors.
 */
const isActor = (expression: ESTree.Expression): boolean => {
  return Option.exists(identifierName(expression), (name) => {
    return Array.contains(ACTORS, name);
  });
};

/**
 * Whether a node does something to a story as a person would: `userEvent.click(…)`, `fireEvent.change(…)`,
 * `pressKeys(…)`. `userEvent.setup()` only prepares it.
 */
const isAction: Predicate.Predicate<ESTree.Node> = (node) => {
  if (node.type !== 'CallExpression') {
    return false;
  }

  if (node.callee.type !== 'MemberExpression') {
    return isActor(node.callee);
  }

  return isActor(node.callee.object) && !isMemberNamed(node.callee, 'setup');
};

/**
 * Whether a node is a named stage, `step('…', …)`.
 */
const isStep = (node: ESTree.Node): node is ESTree.CallExpression => {
  return node.type === 'CallExpression' && isIdentifierNamed(node.callee, 'step');
};

/**
 * Whether a function is the test of a story: what `Story.test(…)` is given, or its `play`.
 */
const isStoryTest = (candidate: ESTree.Node): boolean => {
  if (!isFunctionLike(candidate)) {
    return false;
  }

  return Match.value(candidate.parent).pipe(
    Match.discriminator('type')('CallExpression', ({ callee }) => {
      return callee.type === 'MemberExpression' && isMemberNamed(callee, 'test');
    }),
    Match.discriminator('type')('Property', ({ computed, key }) => {
      return Option.contains(
        staticKeyName({
          computed,
          key,
        }),
        'play',
      );
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether an action stands in a story's test beside another one, and in no named stage of it.
 */
const isUnnamedStage = (action: ESTree.CallExpression, visitorKeys: VisitorKeys): boolean => {
  const around = ancestorsBelowProgram(action);

  return (
    !Array.some(around, isStep) &&
    pipe(
      Array.findFirst(around, isStoryTest),
      Option.exists((test) => {
        return holdsNode(test, visitorKeys, (node) => {
          return node !== action && isAction(node);
        });
      }),
    )
  );
};

/**
 * Requires the test of a story that does more than one thing to name each stage with Storybook's `step`, so that a
 * failure and the Interactions panel say in a person's words how far it came. A test with a single action has one
 * stage, which its own name tells. Not seen are a stage behind a helper of the file, and
 * a user the test sets up itself, which no story needs: the `userEvent` it is given is ready.
 */
export const namedStorySteps = defineRule({
  create: (context) => {
    const { visitorKeys } = context.sourceCode;

    return {
      CallExpression: (call) => {
        if (isAction(call) && isUnnamedStage(call, visitorKeys)) {
          context.report({
            messageId: 'unnamedStage',
            node: call,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Require `step` around each stage of a story test that has more than one.',
    },
    messages: {
      unnamedStage:
        "This test does more than one thing, so name each stage in words a person would use, with what it leads to: `await step('Escape closes the settings', async () => { … })`, where `step` comes with the test's `canvas`. A failure and the Interactions panel then say how far it came.",
    },
    type: 'suggestion',
  },
});
