import { Array, Option } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { pipeCall, pipedSteps } from '#src/shared/lib/pipe-calls.ts';
import { packageReferences } from '#src/shared/lib/references.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * A rule that reports each call that pipes a value, with the source of the value and the number of its steps.
 */
const reportsPipes = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        const pipe = pipeCall(references, node);

        if (Option.isNone(pipe)) {
          return;
        }

        context.report({
          data: {
            steps: `${Array.length(pipedSteps(references, node))}`,
            value: context.sourceCode.getText(pipe.value.value),
          },
          messageId: 'pipe',
          node,
        });
      },
    };
  },
  meta: {
    messages: {
      pipe: 'value {{value}} | steps {{steps}}',
    },
    type: 'suggestion',
  },
});

/**
 * The diagnostic of one pipe call, with the source of its value and the number of its steps.
 */
const piped = (value: string, steps: number) => {
  return {
    message: `value ${value} | steps ${steps}`,
  };
};

ruleTester.run('pipe-calls', reportsPipes, {
  invalid: [
    {
      code: 'const shown = items.pipe(first, show);',
      errors: [piped('items', 2)],
      name: 'the pipe method',
    },
    {
      code: "import { pipe } from 'effect'; const shown = pipe(items, first, show);",
      errors: [piped('items', 2)],
      name: 'the pipe function',
    },
    {
      code: "import { Function } from 'effect'; const shown = Function.pipe(items, first);",
      errors: [piped('items', 1)],
      name: 'the pipe function of the Function module',
    },
    {
      code: "import { pipe as chain } from 'effect/Function'; const shown = chain(items, first);",
      errors: [piped('items', 1)],
      name: 'an aliased import of the pipe function',
    },
    {
      code: "const shown = items['pipe']();",
      errors: [piped('items', 0)],
      name: 'the pipe method without steps',
    },
  ],
  valid: [
    {
      code: "import { pipe } from 'effect'; const shown = pipe();",
      name: 'the pipe function without a value',
    },
    {
      code: "import { pipe } from 'effect'; const shown = pipe(...items, first);",
      name: 'the pipe function with a spread first argument',
    },
    {
      code: 'const shown = pipe(items, first);',
      name: 'an undeclared pipe the references do not count',
    },
    {
      code: "import { pipe } from 'other'; const shown = pipe(items, first);",
      name: 'a pipe of another package',
    },
    {
      code: 'const shown = items.map(first);',
      name: 'another method',
    },
  ],
});
