import { noLoops } from '#src/app/lint/no-loops.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'loop',
};

ruleTester.run('studio/no-loops', noLoops, {
  invalid: [
    {
      code: 'for (let index = 0; index < 3; index += 1) {}',
      errors: [ERROR],
      name: 'counting for',
    },
    {
      code: 'for (const item of items) { use(item); }',
      errors: [ERROR],
      name: 'for of',
    },
    {
      code: 'async function read() { for await (const chunk of chunks) { use(chunk); } }',
      errors: [ERROR],
      name: 'for await',
    },
    {
      code: 'for (const key in record) {}',
      errors: [ERROR],
      name: 'for in',
    },
    {
      code: 'while (isPending()) {}',
      errors: [ERROR],
      name: 'while',
    },
    {
      code: 'do { step(); } while (isPending());',
      errors: [ERROR],
      name: 'do while',
    },
  ],
  valid: ['Array.forEach(items, use);', 'const effect = Effect.forEach(items, read);', 'const repeated = Effect.repeat(step, schedule);'],
});
