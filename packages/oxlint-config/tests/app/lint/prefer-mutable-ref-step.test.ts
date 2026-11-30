import { preferMutableRefStep } from '#src/app/lint/prefer-mutable-ref-step.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

ruleTester.run('studio/prefer-mutable-ref-step', preferMutableRefStep, {
  invalid: [
    {
      code: 'MutableRef.updateAndGet(cancels, Number.increment);',
      errors: [
        {
          data: {
            replacement: 'MutableRef.incrementAndGet',
          },
          messageId: 'preferStep',
        },
      ],
      name: 'updateAndGet with an increment',
    },
    {
      code: 'MutableRef.updateAndGet(cancels, Number.decrement);',
      errors: [
        {
          data: {
            replacement: 'MutableRef.decrementAndGet',
          },
          messageId: 'preferStep',
        },
      ],
      name: 'updateAndGet with a decrement',
    },
    {
      code: 'MutableRef.getAndUpdate(cancels, Number.increment);',
      errors: [
        {
          data: {
            replacement: 'MutableRef.getAndIncrement',
          },
          messageId: 'preferStep',
        },
      ],
      name: 'getAndUpdate with an increment',
    },
    {
      code: 'MutableRef.getAndUpdate(cancels, Number.decrement);',
      errors: [
        {
          data: {
            replacement: 'MutableRef.getAndDecrement',
          },
          messageId: 'preferStep',
        },
      ],
      name: 'getAndUpdate with a decrement',
    },
    {
      code: "import { MutableRef, Number } from 'effect'; MutableRef.update(cancels, Number.increment);",
      errors: [
        {
          data: {
            replacement: 'MutableRef.increment',
          },
          messageId: 'preferStep',
        },
      ],
    },
    {
      code: "import { MutableRef, Number } from 'effect'; MutableRef.update(pending, Number.decrement);",
      errors: [
        {
          data: {
            replacement: 'MutableRef.decrement',
          },
          messageId: 'preferStep',
        },
      ],
    },
    {
      code: "import { MutableRef as Cell, Number as Num } from 'effect'; Cell.update(cancels, Num.increment);",
      errors: [
        {
          messageId: 'preferStep',
        },
      ],
      name: 'aliased imports',
    },
    {
      code: "import { MutableRef, Number, pipe } from 'effect'; pipe(cancels, MutableRef.update(Number.increment));",
      errors: [
        {
          messageId: 'preferStep',
        },
      ],
      name: 'the data-last form of a pipeline',
    },
    {
      code: 'MutableRef.update(cancels, Number.increment);',
      errors: [
        {
          messageId: 'preferStep',
        },
      ],
      name: 'the globals of a snippet',
    },
  ],
  valid: [
    {
      code: 'MutableRef.increment(cancels);',
    },
    {
      code: 'MutableRef.decrement(pending);',
    },
    {
      code: 'MutableRef.update(errors, Array.append(message));',
      name: 'another update',
    },
    {
      code: 'MutableRef.update(elapsed, (time) => { return time + ms; });',
      name: 'a step that is no Number step',
    },
    {
      code: 'MutableRef.update(total, Number.multiply(2));',
      name: 'another Number function',
    },
    {
      code: 'Ref.update(cancels, Number.increment);',
      name: 'an update of another module',
    },
    {
      code: "import { MutableRef } from 'effect'; import { Number } from 'other'; MutableRef.update(cancels, Number.increment);",
      name: 'a Number of another package',
    },
  ],
});
