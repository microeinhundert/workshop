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
          data: {
            method: 'MutableRef.update',
            replacement: 'MutableRef.increment',
          },
          messageId: 'preferCallStep',
        },
      ],
      name: 'an increment passed to MutableRef.update',
    },
    {
      code: "import { MutableRef } from 'effect'; MutableRef.update(cancels, (count) => count - 1);",
      errors: [
        {
          data: {
            method: 'MutableRef.update',
            replacement: 'MutableRef.decrement',
          },
          messageId: 'preferCallStep',
        },
      ],
      name: 'a decrement passed to MutableRef.update',
    },
    {
      code: 'pipe(cancels, MutableRef.update((count) => count + 1));',
      errors: [
        {
          data: {
            method: 'MutableRef.update',
            replacement: 'MutableRef.increment',
          },
          messageId: 'preferPipedCallStep',
        },
      ],
      name: 'an increment passed to the data-last MutableRef.update',
    },
    {
      code: 'MutableRef.updateAndGet(cancels, (count) => count + 1);',
      errors: [
        {
          data: {
            method: 'MutableRef.updateAndGet',
            replacement: 'MutableRef.incrementAndGet',
          },
          messageId: 'preferCallStep',
        },
      ],
      name: 'an increment passed to MutableRef.updateAndGet',
    },
    {
      code: 'MutableRef.updateAndGet(cancels, (count) => count - 1);',
      errors: [
        {
          data: {
            method: 'MutableRef.updateAndGet',
            replacement: 'MutableRef.decrementAndGet',
          },
          messageId: 'preferCallStep',
        },
      ],
      name: 'a decrement passed to MutableRef.updateAndGet',
    },
    {
      code: 'MutableRef.getAndUpdate(cancels, (count) => count + 1);',
      errors: [
        {
          data: {
            method: 'MutableRef.getAndUpdate',
            replacement: 'MutableRef.getAndIncrement',
          },
          messageId: 'preferCallStep',
        },
      ],
      name: 'an increment passed to MutableRef.getAndUpdate',
    },
    {
      code: 'MutableRef.getAndUpdate(cancels, (count) => count - 1);',
      errors: [
        {
          data: {
            method: 'MutableRef.getAndUpdate',
            replacement: 'MutableRef.getAndDecrement',
          },
          messageId: 'preferCallStep',
        },
      ],
      name: 'a decrement passed to MutableRef.getAndUpdate',
    },
    {
      code: 'Array.map(items, (count) => count + 1);',
      errors: [
        {
          data: {
            replacement: 'Number.increment',
          },
          messageId: 'preferStep',
        },
      ],
      name: 'a step passed to another function',
    },
    {
      code: 'const next = (count) => count + 1n;',
      errors: [
        {
          data: {
            replacement: 'BigInt.increment',
          },
          messageId: 'preferStep',
        },
      ],
      name: 'a bigint increment',
    },
    {
      code: 'const previous = (count) => count - 1n;',
      errors: [
        {
          data: {
            replacement: 'BigInt.decrement',
          },
          messageId: 'preferStep',
        },
      ],
      name: 'a bigint decrement',
    },
  ],
  valid: [
    {
      code: 'const next = (count) => count + 2n;',
      name: 'a bigint step of two',
    },
    {
      code: 'const previous = (count) => 1n - count;',
      name: 'one bigint minus the parameter',
    },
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
