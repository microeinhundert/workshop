import { preferNumberStep } from '#src/app/lint/prefer-number-step.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

ruleTester.run('studio/prefer-number-step', preferNumberStep, {
  invalid: [
    {
      code: 'const next = (count) => count + 1;',
      errors: [
        {
          data: {
            replacement: 'Number.increment',
          },
          messageId: 'preferStep',
        },
      ],
    },
    {
      code: 'const previous = (count) => count - 1;',
      errors: [
        {
          data: {
            replacement: 'Number.decrement',
          },
          messageId: 'preferStep',
        },
      ],
    },
    {
      code: 'const next = (count) => 1 + count;',
      errors: [
        {
          messageId: 'preferStep',
        },
      ],
      name: 'the one first',
    },
    {
      code: 'const next = (count) => { return count + 1; };',
      errors: [
        {
          messageId: 'preferStep',
        },
      ],
      name: 'a block that only returns the step',
    },
    {
      code: 'const next = (count: number) => (count + 1);',
      errors: [
        {
          messageId: 'preferStep',
        },
      ],
      name: 'a typed parameter and a parenthesised body',
    },
    {
      code: 'MutableRef.update(cancels, (count) => count + 1);',
      errors: [
        {
          messageId: 'preferStep',
        },
      ],
      name: 'a step passed as a callback',
    },
  ],
  valid: [
    {
      code: 'const next = Number.increment;',
    },
    {
      code: 'const next = (count) => count + 2;',
      name: 'a step of two',
    },
    {
      code: 'const previous = (count) => 1 - count;',
      name: 'one minus the parameter',
    },
    {
      code: 'const sum = (left, right) => left + 1;',
      name: 'two parameters',
    },
    {
      code: 'const next = (count) => other + 1;',
      name: 'another name than the parameter',
    },
    {
      code: 'const next = (count) => count * 1;',
      name: 'another operator',
    },
    {
      code: 'const next = (count) => { log(count); return count + 1; };',
      name: 'a block that does more',
    },
    {
      code: 'const next = (count) => { count + 1; };',
      name: 'a block without a return',
    },
    {
      code: 'const next = async (count) => count + 1;',
      name: 'an async arrow',
    },
    {
      code: 'const next = ({ count }) => count + 1;',
      name: 'a destructured parameter',
    },
    {
      code: 'const next = function (count) { return count + 1; };',
      name: 'a function expression',
    },
  ],
});
