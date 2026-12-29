import { unindented } from '../../../shared/lib/unindented.ts';
import { constantName } from './rule-name.ts';

/**
 * The module of a new rule: a rule that reports nothing yet, whose description and message wait for the rule's text.
 */
export const ruleModule = (name: string): string => {
  return unindented(`
      import { Function } from 'effect';
      import { defineRule } from 'vite-plus/lint/plugins';

      /**
       * Describe what \`house/${name}\` requires, and why.
       */
      export const ${constantName(name)} = defineRule({
        create: Function.constant({}),
        meta: {
          docs: {
            description: 'Describe what the rule requires.',
          },
          messages: {
            finding: 'Say what to do instead.',
          },
          type: 'suggestion',
        },
      });
  `);
};

/**
 * The suite of a new rule: one rejected case the rule does not
 * report yet, so the suite fails until the rule is written.
 */
export const ruleSuite = (name: string): string => {
  return unindented(`
      import { ${constantName(name)} } from '#src/app/lint/${name}.ts';
      import { ruleTester } from '#src/shared/lib/rule-tester.ts';

      /**
       * The diagnostic each rejected case reports.
       */
      const ERROR = {
        messageId: 'finding',
      };

      // Write each case and each error as an object with one key per line (house/require-multiline-objects), and a table
      // of cases as the rows of an it.each, each row an object (house/each-object-rows).
      ruleTester.run('house/${name}', ${constantName(name)}, {
        invalid: [
          {
            code: 'const value = 1;',
            errors: [ERROR],
            name: 'the form the rule rejects',
          },
        ],
        valid: ['const other = 2;'],
      });
  `);
};
