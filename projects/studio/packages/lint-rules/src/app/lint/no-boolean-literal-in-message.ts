import { memberName } from '@microeinhundert/oxlint-config/rule-kit';
import { Array, Function, Match, Option, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isTestFile } from './test-file.ts';

/**
 * The name of a component's messages or events (`LibraryPageMessage`, `LibrarySelectionEvents`, `WidgetAppEvent`).
 */
const MESSAGE_FAMILY = /(?:Message|Events?)$/v;

/**
 * The name of a message or event constructor: a case of the family, in PascalCase.
 */
const CASE_NAME = /^[A-Z]/v;

/**
 * Whether a node is a call of a constructor of a component's messages or events, `LibraryPageMessage.ClickedRetry()`.
 */
const isMessageConstructor = (node: ESTree.CallExpression): boolean => {
  const { callee } = node;

  if (callee.type !== 'MemberExpression' || callee.object.type !== 'Identifier') {
    return false;
  }

  if (!MESSAGE_FAMILY.test(callee.object.name)) {
    return false;
  }

  return Option.exists(memberName(callee), (name) => {
    return CASE_NAME.test(name);
  });
};

/**
 * Whether a payload value is a boolean literal, or an object literal that holds one in any of its properties, however
 * deeply nested.
 */
const holdsBooleanLiteral = (value: ESTree.Node): boolean => {
  return Match.value(value).pipe(
    Match.discriminator('type')('ObjectExpression', ({ properties }) => {
      return Array.some(properties, (property) => {
        return property.type === 'Property' && holdsBooleanLiteral(property.value);
      });
    }),
    Match.discriminator('type')('Literal', (literal) => {
      return Predicate.isBoolean(literal.value);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Reports a message or event constructor called with an object that holds a boolean literal, such as
 * `ChangedBusy({ isBusy: true })`. A message names what happened, and a flag with two literal values is two events
 * under one name whose reducer branches on the flag: send `StartedRun` and `EndedRun`, each with a reducer of its own.
 * A flag read from the model or the DOM (`checked`, a variable) is data, not a literal, and passes. Object literals
 * nested in the payload are searched too. The rule names a family by its constructor's receiver
 * (`…Message.Case(…)`, `…Event(s).Case(…)`), so a boolean passed positionally and a constructor reached through an
 * alias of the family are not seen. Files under a `tests/` folder are not checked.
 */
export const noBooleanLiteralInMessage = defineRule({
  create: (context) => {
    if (isTestFile(context.filename)) {
      return {};
    }

    return {
      CallExpression: (node) => {
        const payload = Array.head(node.arguments);

        if (Option.isNone(payload) || payload.value.type !== 'ObjectExpression' || !isMessageConstructor(node)) {
          return;
        }

        if (holdsBooleanLiteral(payload.value)) {
          context.report({
            messageId: 'booleanLiteral',
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow a message or event constructor called with a boolean literal in its payload.',
    },
    messages: {
      booleanLiteral: 'A flag with a literal value is two messages under one name: send one message for each value (`StartedRun` and `EndedRun`, not `ChangedBusy({ isBusy })`), each with its own reducer.',
    },
    type: 'suggestion',
  },
});
