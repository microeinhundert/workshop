import { Array } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';
import { RuleTester } from 'vite-plus/lint/plugins-dev';

import { undeclaredEffectNames } from '#src/shared/lib/effect/case-imports.ts';

/**
 * A rule that reports the names of Effect that nothing in the code declares, in one text.
 */
const undeclared = defineRule({
  create: (context) => {
    return {
      Program: (node) => {
        const names = undeclaredEffectNames(context.sourceCode);

        if (Array.isReadonlyArrayNonEmpty(names)) {
          context.report({
            message: Array.join(names, ' '),
            node,
          });
        }
      },
    };
  },
});

// The tester itself, not the house one, which adds the imports whose lack these cases are about.
new RuleTester({
  languageOptions: {
    env: {
      builtin: true,
    },
    parserOptions: {
      lang: 'ts',
    },
  },
}).run('undeclaredEffectNames', undeclared, {
  invalid: [
    {
      code: 'pipe(load, Effect.map(count), Effect.runSync);',
      errors: [
        {
          message: 'pipe Effect',
        },
      ],
      name: 'names nothing declares, each once',
    },
    {
      code: "import { Effect as Fx } from 'effect'; Effect.map(load, count);",
      errors: [
        {
          message: 'Effect',
        },
      ],
      name: 'a name imported under another one, which the text of the case seems to declare',
    },
  ],
  valid: [
    {
      code: "import { Effect } from 'effect'; Effect.map(load, count);",
      name: 'an imported name',
    },
    {
      code: 'const run = (Effect) => Effect.map(load, count);',
      name: 'a parameter',
    },
    {
      code: 'const counts: Record<string, number> = Array.from(entries); Failed.make(counts);',
      name: 'names of the language, and one that is none of Effect',
    },
  ],
});
