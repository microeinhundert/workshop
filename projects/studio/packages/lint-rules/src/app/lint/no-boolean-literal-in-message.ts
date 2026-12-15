import { memberName } from '@microeinhundert/oxlint-config/rule-kit';
import { Array, Option, pipe, Predicate, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

/**
 * A test file: a test sends the messages and events its component sends, so the rule leaves it alone.
 */
const TEST_FILE = /(?:^|\/)tests\//v;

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
 * Whether a property of an object literal holds a boolean literal.
 */
const isBooleanLiteralProperty = (property: ESTree.ObjectExpression['properties'][number]): boolean => {
  if (property.type !== 'Property' || property.value.type !== 'Literal') {
    return false;
  }

  return Predicate.isBoolean(property.value.value);
};

/**
 * Reports a message or event constructor called with an object that holds a boolean literal, such as
 * `ChangedBusy({ isBusy: true })`. A message names what happened, and a flag with two literal values is two events
 * under one name whose reducer branches on the flag: send `StartedRun` and `EndedRun`, each with a reducer of its own.
 * A flag read from the model or the DOM (`checked`, a variable) is data, not a literal, and passes. Files under a
 * `tests/` folder are not checked.
 */
export const noBooleanLiteralInMessage = defineRule({
  create: (context) => {
    if (TEST_FILE.test(pipe(context.filename, String.replaceAll('\\', '/')))) {
      return {};
    }

    return {
      CallExpression: (node) => {
        const payload = Array.head(node.arguments);

        if (Option.isNone(payload) || payload.value.type !== 'ObjectExpression' || !isMessageConstructor(node)) {
          return;
        }

        if (Array.some(payload.value.properties, isBooleanLiteralProperty)) {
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
