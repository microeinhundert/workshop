import { ruleTester } from '#src/rule-tester.ts';
import { noReturnTernary } from '#src/rules/no-return-ternary.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'noReturnTernary',
};

ruleTester.run('studio/no-return-ternary', noReturnTernary, {
  invalid: [
    {
      code: 'const pick = () => { return ready ? value : fallback; };',
      errors: [ERROR],
    },
    {
      code: 'const pick = () => { return (ready ? value : fallback); };',
      errors: [ERROR],
    },
    {
      code: 'const pick = () => { return (ready ? value : fallback) as Value; };',
      errors: [ERROR],
    },
    {
      code: 'const pick = () => { return (ready ? value : fallback) satisfies Value; };',
      errors: [ERROR],
    },
    {
      code: 'const pick = () => { return (ready ? value : fallback)!; };',
      errors: [ERROR],
    },
  ],
  valid: [
    'const pick = () => { if (!ready) { return fallback; } return value; };',
    'const pick = () => { const chosen = ready ? value : fallback; return chosen; };',
    'const pick = () => { return label(ready ? value : fallback); };',
  ],
});
