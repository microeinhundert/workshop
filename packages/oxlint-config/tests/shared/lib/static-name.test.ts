import { Array, Function, Option, Predicate } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isNodeOfType } from '#src/shared/lib/node-types.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';
import { staticKeyName, staticName, staticString } from '#src/shared/lib/static-name.ts';

/**
 * The text an optional name reports, `none` when there is none.
 */
const shown = (name: Option.Option<string>): string => {
  return Option.getOrElse(name, Function.constant('none'));
};

/**
 * Reports the static key name of each property of a probed object.
 */
const reportKeys = (context: Context, object: ESTree.ObjectExpression) => {
  Array.forEach(Array.filter(object.properties, isNodeOfType('Property')), (property) => {
    context.report({
      data: {
        name: shown(staticKeyName(property)),
      },
      messageId: 'key',
      node: property,
    });
  });
};

/**
 * Reports the static name and the static string of a probed argument.
 */
const reportName = (context: Context, argument: ESTree.Node) => {
  context.report({
    data: {
      name: shown(staticName(argument)),
      string: shown(staticString(argument)),
    },
    messageId: 'name',
    node: argument,
  });
};

/**
 * A rule that reports, for each argument of a `probe(…)` call, its static name and its static string, and, for each
 * property of an object argument, its static key name.
 */
const reportsNames = defineRule({
  create: (context) => {
    return {
      CallExpression: (node) => {
        if (node.callee.type !== 'Identifier' || node.callee.name !== 'probe') {
          return;
        }

        Array.forEach(Array.filter(node.arguments, isNodeOfType('ObjectExpression')), (object) => {
          reportKeys(context, object);
        });
        Array.forEach(Array.filter(node.arguments, Predicate.not(isNodeOfType('ObjectExpression'))), (argument) => {
          reportName(context, argument);
        });
      },
    };
  },
  meta: {
    messages: {
      key: 'key {{name}}',
      name: 'name {{name}} | string {{string}}',
    },
    type: 'suggestion',
  },
});

/**
 * The diagnostic of one probed argument, with its static name and its static string.
 */
const named = (name: string, string: string) => {
  return {
    message: `name ${name} | string ${string}`,
  };
};

/**
 * The diagnostic of one property of a probed object, with its static key name.
 */
const keyed = (name: string) => {
  return {
    message: `key ${name}`,
  };
};

ruleTester.run('static-name', reportsNames, {
  invalid: [
    {
      code: 'probe(promise);',
      errors: [named('promise', 'none')],
      name: 'an identifier',
    },
    {
      code: "probe('promise');",
      errors: [named('promise', 'promise')],
      name: 'a string literal',
    },
    {
      code: 'probe(`Store.read`);',
      errors: [named('Store.read', 'Store.read')],
      name: 'a template literal without expressions',
    },
    {
      code: `probe(\`Store.\${name}\`, 1, null);`,
      errors: [named('none', 'none'), named('none', 'none'), named('none', 'none')],
      name: 'a template literal with an expression and literals that are no strings',
    },
    {
      code: `probe({ cause: 1, 'cause': 2, ['cause']: 3, [\`cause\`]: 4, [cause]: 5, [\`\${cause}\`]: 6, 1: 7 });`,
      errors: [keyed('cause'), keyed('cause'), keyed('cause'), keyed('cause'), keyed('none'), keyed('none'), keyed('none')],
      name: 'the keys of an object',
    },
  ],
  valid: [],
});
